import type { Atmosphere } from '@contrat/astres';                         // atmosphère servie avec l'astre
import { abs, dot, exp, exp2, float, Fn, If, int, length, log, Loop, max, min, mix, normalize, positionLocal, pow, select, smoothstep, sqrt, uniform, vec3, vec4 } from 'three/tsl';   // langage des shaders de three.js
import { BackSide, Color, CustomBlending, FrontSide, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, Quaternion, SRGBColorSpace, Vector3, type BufferGeometry, type Node, type Object3D } from 'three/webgpu';   // briques de three.js
import type { Point } from '../../Computing/astres.ts';                  // vecteur de l'espace
import { eclairage, opaciteAuZoom, parametres } from './diffusion.ts';    // paramètres, translucidité et direction de la lumière
import { VISIBLE } from './reperes.ts';                                   // taille à l'écran sous laquelle un astre n'est qu'un repère

/** Éclairement du Soleil au haut de l'atmosphère, dans l'unité du calcul, celui de l'ancienne version : règle la clarté du voile. */
const SOLEIL = 14;

/**
 * Part du voile gardée devant le sol, ou devant les nuages, reprise de l'ancienne version : les couleurs se mêlent sur l'écran, déjà
 * corrigées en gamma, où le voile entier délaverait les cartes. La moitié sur la Terre rend le bleu de son disque vu de l'espace.
 */
const VOILE: Readonly<Record<string, number>> = { terre: 0.5 };

/** Part du voile gardée devant le sol pour les autres astres. */
const VOILE_LEGER = 0.15;

/** Éclairement des nuages, repris de l'ancienne version : côté jour, une part fixe plus une part qui suit la hauteur du Soleil… */
const JOUR: readonly [number, number] = [0.42, 0.7];

/** … et côté nuit, presque noirs comme la nuit des autres astres : 5 % une fois corrigés en gamma, là où les 0,04 de l'ancienne version donnaient 22 %. */
const NUIT: readonly [number, number, number] = [0.004, 0.0036, 0.003];

/** Cosinus de la hauteur du Soleil entre lesquels les nuages passent de la nuit au jour, en fondu. */
const CREPUSCULE: readonly [number, number] = [-0.2, 0.3];

/** Marge sous la référence : une caméra plus basse que le sol de l'ellipsoïde est remontée juste au-dessus. */
const AU_RAS = 1.00001;

/**
 * Fonction de Chapman approchée par Schüler (GPU Pro 3) : épaisseur de l'air traversé vers le Soleil depuis un point d'altitude h,
 * sur un astre de rayon X, les deux en demi-hauteurs (hauteur d'échelle × ln 2), sous un cosinus de hauteur du Soleil mu ; rendue
 * en hauteurs d'échelle au niveau de référence, la densité du point comprise. Quand le rayon vers le Soleil passe sous la
 * référence, le point est dans l'ombre de l'astre.
 */
const chapman = Fn(([X, h, mu]: [Node<'float'>, Node<'float'>, Node<'float'>]) => {
  const c = sqrt(X.add(h)).toVar();                                       // racine du rayon du point
  const resultat = float(0).toVar();                                      // épaisseur rendue
  If(mu.greaterThanEqual(0), () => {   // Soleil au-dessus de l'horizon du point
    resultat.assign(c.div(c.mul(mu).add(1)).mul(exp2(h.negate())));       // chemin direct
  }).Else(() => {   // Soleil sous l'horizon du point
    const x0 = sqrt(float(1).sub(mu.mul(mu))).mul(X.add(h)).toVar();      // distance au centre du point le plus bas du chemin
    If(x0.lessThan(X), () => {   // le chemin traverse l'astre
      resultat.assign(1e6);                                               // ombre de l'astre
    }).Else(() => {   // le chemin frôle l'astre au-dessus de la référence
      resultat.assign(sqrt(x0).mul(2).mul(exp2(X.sub(x0))).sub(c.div(float(1).sub(c.mul(mu))).mul(exp2(h.negate()))));   // les deux moitiés du chemin
    });
  });
  return resultat;                                                        // épaisseur, en hauteurs d'échelle
});

/** Atmosphère dessinée : sa coquille et ce qui la met à jour à chaque image. */
export interface Coquille {
  mesh: Mesh;                                                             // sphère posée sur l'astre, dessinée après lui
  placer(astre: Object3D, camera: Vector3, soleil: Vector3, ombre: number, pas: number, echelle: number): void;   // suit l'astre, la caméra et le Soleil
  liberer(): void;                                                        // matériau libéré
}

/**
 * Atmosphère d'une planète solide en three.js (EF-406), posée par-dessus son globe CesiumJS ou sa sphère : diffusion simple de la
 * lumière du Soleil par les molécules et les particules, calculée pour chaque pixel le long du rayon de vue, l'ombre de l'astre
 * comprise, en km dans le repère de l'astre. La couleur sort prémultipliée : la lumière diffusée s'ajoute, et ce qui est derrière
 * s'éteint de la part absorbée, jamais moins que la lumière ajoutée une fois corrigée en gamma, pour que la toile reste valable
 * pour le navigateur. Les nuages de Vénus sont une surface opaque, de leur couleur vue à l'œil nu (EF-406) ; de près, toute
 * l'atmosphère devient translucide et se traverse (EF-405). Le nombre de pas vient de render-quality.
 */
export function creerAtmosphere(id: string, atmosphere: Atmosphere, rayons: readonly [number, number, number], sphere: BufferGeometry): Coquille {
  const calcul = parametres(atmosphere, rayons);                          // en km et par km
  const nuage = atmosphere.nuages ? new Color().setRGB(...atmosphere.nuages.couleur, SRGBColorSpace) : null;   // couleur des nuages, linéaire
  const u = {   // valeurs du shader, mises à jour à chaque image
    camera: uniform(new Vector3()),                                       // caméra dans le repère de l'astre, en km
    soleil: uniform(new Vector3(1, 0, 0)),                                // direction du Soleil, vecteur unité du même repère
    lumiere: uniform(new Vector3(1, 0, 0)),                               // direction de la lumière diffusée : le Soleil, ou la caméra sans l'ombre
    ombre: uniform(1),                                                    // part de l'ombre voulue par le bouton Ombre
    opacite: uniform(1),                                                  // translucidité au zoom
    pas: uniform(12, 'int'),                                              // pas le long du rayon de vue
  };
  const haut = float(calcul.haut);                                        // rayon du haut, km
  const reference = vec3(...calcul.reference);                            // demi-axes de la référence, km
  const rayleigh = vec3(...calcul.rayleigh);                              // diffusion des molécules, par km
  const mie = vec3(...calcul.mie);                                        // diffusion des particules, par km
  const extinction = vec3(...calcul.extinction);                          // extinction des particules, par km
  const hR = float(calcul.hauteurRayleigh);                               // hauteur d'échelle des molécules, km
  const hM = float(calcul.hauteurMie);                                    // hauteur d'échelle des particules, km
  const demiR = float(calcul.hauteurRayleigh * Math.LN2);                 // demi-hauteur des molécules, km
  const demiM = float(calcul.hauteurMie * Math.LN2);                      // demi-hauteur des particules, km
  const g = atmosphere.asymetrie;                                         // asymétrie des particules
  const phaseMie = (3 / (8 * Math.PI)) * ((1 - g * g) / (2 + g * g));     // facteur constant de la phase de Cornette-Shanks
  const voile = VOILE[id] ?? VOILE_LEGER;                                 // part du voile devant le sol
  const nuages = nuage && ((mu: Node<'float'>): Node<'vec3'> => {   // couleur des nuages sous un Soleil de hauteur donnée, pour un astre qui en a
    const teinte = vec3(nuage.r, nuage.g, nuage.b);                       // couleur vue à l'œil nu
    const jour = smoothstep(CREPUSCULE[0], CREPUSCULE[1], mu);            // part de jour
    const eclaire = teinte.mul(mix(vec3(...NUIT), vec3(max(mu, 0).mul(JOUR[1]).add(JOUR[0])), jour));   // jour et nuit
    return mix(teinte, eclaire, u.ombre);                                 // sans l'ombre, éclairés partout
  });
  const mesurer = (point: Node<'vec3'>) => {   // verticale d'un point, rayon de la référence sous lui et altitude, en km
    const r = length(point).toVar();                                      // distance au centre
    const n = point.div(r).toVar();                                       // verticale
    const sol = float(1).div(length(n.div(reference))).toVar();           // rayon de la référence sous le point
    return { n, sol, h: max(r.sub(sol), 0).toVar() };                     // altitude au-dessus de la référence, jamais dessous
  };
  const pixel = Fn(() => {   // couleur prémultipliée d'un pixel de la coquille
    const brute = u.camera;                                               // caméra, km
    const dessous = dot(brute.div(reference), brute.div(reference)).lessThan(1);   // caméra sous la référence
    const o = nuages ? brute : select(dessous, brute.div(length(brute.div(reference))).mul(AU_RAS), brute);   // sans nuages, jamais sous le sol
    const d = normalize(positionLocal.mul(calcul.coquille).sub(o)).toVar();   // direction du rayon de vue
    const sortie = vec4(0).toVar();                                       // rien hors de l'atmosphère
    const b = dot(o, d).toVar();                                          // projection de la caméra sur le rayon
    const disque = b.mul(b).sub(dot(o, o).sub(haut.mul(haut))).toVar();   // discriminant de la sphère du haut
    If(disque.greaterThan(0), () => {   // le rayon croise le haut de l'atmosphère
      const racine = sqrt(disque).toVar();                                // demi-corde
      const debut = max(b.negate().sub(racine), 0).toVar();               // entrée, ou la caméra si elle est dedans
      const fin = max(b.negate().add(racine), debut).toVar();             // sortie ; nulle si l'atmosphère est derrière la caméra
      const os = o.div(reference);                                        // caméra, la référence ramenée à la sphère unité
      const ds = d.div(reference);                                        // rayon, de même
      const ea = dot(ds, ds).toVar();                                     // coefficients de l'intersection
      const eb = dot(os, ds).toVar();                                     // …
      const ec = dot(os, os).sub(1).toVar();                              // négatif : caméra sous les nuages de Vénus
      const ed = eb.mul(eb).sub(ea.mul(ec)).toVar();                      // discriminant de la référence
      const surface = float(0).toVar();                                   // 1 si le rayon s'arrête sur la référence
      If(ec.lessThan(0), () => {   // caméra sous la référence : rien à traverser au-dessus d'elle
        fin.assign(debut);                                                // chemin nul
      }).ElseIf(ed.greaterThan(0), () => {   // le rayon peut toucher la référence
        const touche = eb.negate().sub(sqrt(ed)).div(ea);                 // premier point de contact
        If(touche.greaterThan(0), () => {   // devant la caméra
          fin.assign(min(fin, touche));                                   // le chemin s'arrête au sol, ou aux nuages
          surface.assign(1);                                              // le rayon touche la référence
        });
      });
      const pas = fin.sub(debut).div(float(u.pas)).toVar();               // longueur d'un pas, km
      const profondeur = vec3(0).toVar();                                 // épaisseur optique de la caméra au pas en cours
      const moleculaire = vec3(0).toVar();                                // lumière diffusée par les molécules, avant la phase
      const particulaire = vec3(0).toVar();                               // lumière diffusée par les particules, avant la phase
      If(pas.greaterThan(0), () => {   // le rayon traverse de l'air
        const avant = mesurer(o.add(d.mul(debut))).h.toVar();             // altitude au début du pas
        const avantR = exp(avant.negate().div(hR)).toVar();               // densité relative des molécules au début du pas
        const avantM = exp(avant.negate().div(hM)).toVar();               // densité relative des particules au début du pas
        Loop({ start: int(0), end: u.pas, type: 'int', condition: '<' }, ({ i }) => {   // chaque pas du rayon
          const bout = debut.add(pas.mul(float(i).add(1))).toVar();       // fin du pas, km le long du rayon
          const apres = mesurer(o.add(d.mul(bout))).h.toVar();            // altitude à la fin du pas
          const apresR = exp(apres.negate().div(hR)).toVar();             // densité relative des molécules à la fin du pas
          const apresM = exp(apres.negate().div(hM)).toVar();             // densité relative des particules à la fin du pas
          const montee = apres.sub(avant).toVar();                        // montée le long du pas, km
          const plat = abs(montee).lessThan(1e-3);                        // pas presque à altitude constante
          const colonneR = select(plat, avantR.add(apresR).mul(0.5), avantR.sub(apresR).mul(hR).div(montee)).mul(pas).toVar();   // molécules traversées, exactes quand l'altitude varie en ligne droite : la densité près du sol ne passe pas entre deux pas
          const colonneM = select(plat, avantM.add(apresM).mul(0.5), avantM.sub(apresM).mul(hM).div(montee)).mul(pas).toVar();   // particules traversées, de même
          const local = rayleigh.mul(colonneR).add(extinction.mul(colonneM)).toVar();   // épaisseur optique du pas
          const milieu = mesurer(o.add(d.mul(bout.sub(pas.mul(0.5)))));    // milieu du pas
          const mu = dot(milieu.n, u.lumiere).toVar();                    // hauteur de la lumière vue du pas
          const hauteurR = max(log(max(colonneR.div(pas), 1e-30)).mul(hR).negate(), 0);   // altitude où la densité des molécules vaut sa moyenne sur le pas
          const hauteurM = max(log(max(colonneM.div(pas), 1e-30)).mul(hM).negate(), 0);   // de même pour les particules
          const versSoleil = rayleigh.mul(chapman(milieu.sol.div(demiR), hauteurR.div(demiR), mu).mul(hR)).add(extinction.mul(chapman(milieu.sol.div(demiM), hauteurM.div(demiM), mu).mul(hM)));   // épaisseur jusqu'au Soleil
          const attenuation = exp(profondeur.add(local.mul(0.5)).add(versSoleil).negate()).toVar();   // lumière qui arrive jusqu'à la caméra
          moleculaire.addAssign(attenuation.mul(colonneR));               // part des molécules
          particulaire.addAssign(attenuation.mul(colonneM));              // part des particules
          profondeur.addAssign(local);                                    // le rayon avance
          avant.assign(apres);                                            // le pas suivant part d'ici
          avantR.assign(apresR);                                          // avec ses densités
          avantM.assign(apresM);                                          // …
        });
      });
      const angle = dot(d, u.lumiere).toVar();                            // cosinus entre le rayon et la lumière
      const phaseR = angle.mul(angle).add(1).mul(3 / (16 * Math.PI));     // phase de Rayleigh
      const phaseM = angle.mul(angle).add(1).mul(phaseMie).div(pow(max(angle.mul(-2 * g).add(1 + g * g), 1e-4), 1.5));   // phase de Cornette-Shanks
      const gain = mix(float(1), float(voile), surface).toVar();          // part du voile devant le sol, ou les nuages
      const diffuse = rayleigh.mul(moleculaire).mul(phaseR).add(mie.mul(particulaire).mul(phaseM)).mul(gain.mul(SOLEIL));   // lumière diffusée vers la caméra
      const transmise = exp(profondeur.negate()).toVar();                 // part de ce qui est derrière qui passe
      const lumiere = vec3(1).sub(exp(diffuse.negate())).toVar();         // adoucie, sans saturer
      const couverture = float(1).sub(dot(transmise, vec3(1 / 3))).mul(gain).toVar();   // part de ce qui est derrière, éteinte
      if (nuages) {   // Vénus : la référence est le sommet des nuages, opaques
        If(ec.lessThan(0), () => {   // caméra sous le sommet des nuages : un voile uniforme, éclairé comme le sommet au-dessus d'elle
          lumiere.assign(nuages(dot(normalize(o), u.soleil)));            // nuages traversés
          couverture.assign(1);                                           // opaques, avant la translucidité
        }).ElseIf(surface.greaterThan(0), () => {   // le rayon touche les nuages
          lumiere.addAssign(nuages(dot(normalize(o.add(d.mul(fin))), u.soleil)).mul(transmise));   // vus à travers la brume au-dessus
          couverture.assign(1);                                           // opaques
        });
      }
      lumiere.assign(min(lumiere, vec3(1)));                              // jamais au-delà du blanc
      const fort = max(lumiere.x, max(lumiere.y, lumiere.z)).toVar();     // composante la plus claire
      const gamma = select(fort.lessThanEqual(0.0031308), fort.mul(12.92), pow(fort, 1 / 2.4).mul(1.055).sub(0.055));   // la même, corrigée en gamma pour l'écran
      sortie.assign(vec4(lumiere, min(max(couverture, gamma), 1)).mul(u.opacite));   // couleur prémultipliée, translucide au zoom
    });
    return sortie;                                                        // pixel de la coquille
  });
  const materiau = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });   // transparent, sans profondeur
  materiau.colorNode = pixel();                                           // couleur calculée
  materiau.blending = CustomBlending;                                     // couleur prémultipliée :
  materiau.blendSrc = OneFactor;                                          // la lumière diffusée s'ajoute
  materiau.blendDst = OneMinusSrcAlphaFactor;                             // ce qui est derrière s'éteint de la couverture
  materiau.blendSrcAlpha = OneFactor;                                     // même règle pour la transparence de la toile,
  materiau.blendDstAlpha = OneMinusSrcAlphaFactor;                        // posée ensuite sur le globe de CesiumJS
  const mesh = new Mesh(sphere, materiau);                                // coquille de l'atmosphère
  mesh.scale.setScalar(calcul.coquille);                                  // un peu plus grande que le haut
  mesh.renderOrder = 1;                                                   // dessinée après les astres et leur profondeur
  const inverse = new Quaternion();                                       // du repère des orbites vers celui de l'astre
  const local = new Vector3();                                            // vecteur de travail, repère de l'astre
  const versCamera: Point = [0, 0, 0];                                    // direction de la caméra, depuis le centre
  const versSoleil: Point = [0, 0, 0];                                    // direction du Soleil, depuis le centre
  return {   // coquille prête
    mesh,                                                                 // ajoutée à la scène par l'appelant
    placer(astre, camera, soleil, ombre, pas, echelle) {   // à chaque image ; caméra et Soleil dans le repère des orbites
      mesh.position.copy(astre.position);                                 // sur l'astre
      mesh.quaternion.copy(astre.quaternion);                             // tournée avec lui : ses axes sont ceux de la référence
      inverse.copy(astre.quaternion).invert();                            // vers le repère de l'astre
      const distance = local.copy(camera).sub(astre.position).applyQuaternion(inverse).length();   // caméra dans le repère de l'astre, km
      mesh.visible = astre.visible && (calcul.haut / distance) * echelle >= VISIBLE;   // avec l'astre, tant qu'il se voit lui-même
      if (!mesh.visible) return;                                          // rien à calculer
      u.camera.value.copy(local);                                         // origine des rayons
      local.divideScalar(distance).toArray(versCamera);                   // direction de la caméra
      local.copy(soleil).sub(astre.position).applyQuaternion(inverse).normalize().toArray(versSoleil);   // direction du Soleil
      u.soleil.value.set(...versSoleil);                                  // éclaire les nuages
      u.lumiere.value.set(...eclairage(versSoleil, versCamera, ombre));   // le Soleil, ou de face sans l'ombre
      u.ombre.value = ombre;                                              // nuages éclairés partout sans l'ombre
      u.opacite.value = opaciteAuZoom(atmosphere.translucide, distance - Math.max(...rayons));   // translucide de près (EF-405)
      u.pas.value = pas;                                                  // budget de render-quality
      const dedans = distance < calcul.coquille;                          // caméra dans la coquille
      if ((materiau.side === BackSide) !== dedans) {   // elle y entre, ou en sort
        materiau.side = dedans ? BackSide : FrontSide;                    // dedans, la face intérieure porte le calcul
        materiau.depthTest = !dedans;                                     // dehors, ce qui passe devant la cache ; dedans, rien ne la cache
        materiau.needsUpdate = true;                                      // nouveau réglage du rendu
      }
    },
    liberer() {   // fin de la scène
      materiau.dispose();                                                 // matériau libéré ; la sphère appartient à la scène
    },
  };
}
