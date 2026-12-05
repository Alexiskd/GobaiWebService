import type { Astre, Rotation } from '@contrat/astres';                  // astre servi, dont le globe ou le modèle est dessiné ; sa rotation
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';    // caméra de base : tourner et zoomer autour de l'astre cadré
import { AmbientLight, BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PointLight, Quaternion, Scene, SphereGeometry, Vector3 } from 'three/webgpu'; // briques de three.js
import { axes, lireLesAstres, positions, revolution, trace, type Point } from '../../Computing/astres.ts';   // listing du serveur, interpolation, rotation et forme du globe
import { avancer, ETAPES, terminer } from '../../Fairing/chargement/chargement.ts';   // barre de l'écran de chargement
import { creerAtmosphere, type Coquille } from './atmosphere.ts';            // atmosphères des planètes solides (EF-406)
import { chargerModele, type ModeleCharge } from './modele.ts';             // modèles 3D des astres de forme irrégulière (EF-202)
import { creerGlobe, type Globe } from '../astre-solide/globe.ts';         // globe CesiumJS des astres solides
import { creerNoms } from '../astre-solide/noms.ts';                      // noms des continents, posés sur le globe
import { renderQuality } from '../render-quality/render-quality.module.ts';   // budgets et cadence
import { astreDeLAdresse } from './adresse.ts';                            // astre désigné par l'adresse de la page
import { lireTeintes, suivreLeTheme } from './couleurs.ts';                 // couleurs de la palette
import { creerReperes, VISIBLE } from './reperes.ts';                      // point et nom des astres trop petits pour se voir
import { creerRendu } from './rendu.ts';                                    // WebGPU, ou WebGL 2
import { ombreEnFondu, partDOmbre } from './ombre.ts';                     // bouton Ombre : part de l'ombre, en fondu
import { affiches, reference } from './visibilite.ts';                     // astre de référence et astres affichés
import { publierLaVue } from './vue.ts';                                    // distance et globe dessiné, lus par l'interface

/** Centre du repère, pour un astre absent du listing. */
const ORIGINE: Point = [0, 0, 0];

/** Points du tracé d'une orbite entre deux positions servies : assez pour que l'orbite passe au centre de son astre, même de près. */
const FINESSE = 16;

/** Ouverture verticale de la caméra, en degrés. */
const OUVERTURE = 45;

/** Tangente de la demi-ouverture : écart vu au bord haut de l'image, par unité de distance. */
const TANGENTE = Math.tan((OUVERTURE * Math.PI) / 360);

/** Part du côté le plus court de l'écran occupée par l'astre cadré à l'ouverture. */
const PART = 0.5;

/** Temps pendant lequel la caméra reste en mouvement après un geste, le temps de son amorti (ms). */
const AMORTI = 1000;

/** Écart entre deux mesures du temps GPU (ms). */
const MESURE_GPU = 1000;

/** Altitude la plus basse de la caméra au-dessus du sol, en km : de l'ellipsoïde de l'astre, ou de son relief quand il est dessiné. */
const PLANCHER = 0.1;

/** Attente la plus longue des tuiles du globe après la première image, en millisecondes : un réseau lent n'immobilise pas l'écran de chargement. */
const ATTENTE = 5000;

/** Durée du pivot de l'image quand la caméra change de repère, en millisecondes : un fondu, jamais une bascule (charte p. 9). */
const PIVOT = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600;

/** Rayon de l'ellipsoïde de demi-axes donnés dans une direction donnée (repère de l'astre), en km. */
function rayonDans([a, b, c]: readonly number[], direction: Vector3): number {
  const longueur = direction.length() || 1;                               // direction normalisée sans la modifier
  return 1 / Math.hypot(direction.x / (longueur * a), direction.y / (longueur * b), direction.z / (longueur * c)); // point de l'ellipsoïde sur cette direction
}

/**
 * Lance la scène du système solaire dans le conteneur : chaque astre à sa position de l'instant (EF-101), son orbite (EF-104),
 * son repère (EF-105), l'astre de l'adresse cadré à l'ouverture, la Terre à l'accueil (EF-108). Un astre solide cartographié est
 * dessiné par CesiumJS avec sa première couche (EF-204, EF-303, EF-401), dans son ombre, que le bouton Ombre retire en fondu sur
 * tous les astres (6.5, ENF-22), et la Terre avec les noms de ses continents (EF-312). Vénus, la Terre et Mars ont leur atmosphère
 * (EF-405, EF-406). Chaque astre qui a une rotation tourne sur lui-même ; Phobos et Deimos sont dessinés par leur modèle 3D (EF-202).
 * Près de l'astre cadré, la caméra tourne avec lui et descend jusqu'au sol. Rend la fonction qui arrête tout.
 */
export async function lancerLaScene(conteneur: HTMLElement): Promise<() => void> {
  const astres = await lireLesAstres();                                   // listing lu une fois (7.4 : lu avant de dessiner)
  avancer(ETAPES.astres);                                                 // la barre avance
  const rendu = await creerRendu(renderQuality.lissage);                   // lissage selon le profil
  if (!rendu) {   // ni WebGPU ni WebGL 2
    terminer();                                                           // l'interface s'affiche sans scène
    return () => undefined;                                               // aucune scène à arrêter
  }
  avancer(ETAPES.carte);                                                  // carte graphique prête
  const { renderer, webgpu } = rendu;                                     // moteur prêt
  renderer.onDeviceLost = () => void renderer.setAnimationLoop(null);     // carte graphique perdue : la scène s'arrête sans message, l'interface reste
  const scene = new Scene();                                              // fond transparent : celui de la page
  const espace = new Group();                                             // astres, orbites et lumière, dans le repère écliptique J2000
  scene.add(espace);                                                      // tourné à chaque image vers le repère de la caméra
  const camera = new PerspectiveCamera(OUVERTURE, 1, 0.001, 1e11);        // d'un mètre à 100 milliards de km
  camera.up.set(0, 0, 1);                                                 // le nord du repère de la caméra en haut
  const lumiere = new PointLight(0xffffff, Math.PI, 0, 0);                // le Soleil éclaire sans s'affaiblir avec la distance
  const ambiante = new AmbientLight(0xffffff, 0);                         // sans ombre, elle éclaire chaque astre en entier, comme le Soleil de face ; éteinte à l'ouverture
  espace.add(lumiere, ambiante);                                          // ombre active : le Soleil seul, jour et nuit vrais sur chaque astre
  const sphere = new SphereGeometry(1, 64, 32).rotateX(Math.PI / 2);      // sphère unité, pôles sur l'axe z
  const matieres = {   // matériaux partagés par tous les astres
    astre: new MeshLambertMaterial(),                                     // astre éclairé par le Soleil
    soleil: new MeshBasicMaterial(),                                      // le Soleil brille seul
    orbite: new LineBasicMaterial(),                                      // trait des orbites
    globe: new MeshBasicMaterial({ colorWrite: false }),                  // astre dessiné par CesiumJS : seule sa profondeur compte, pour cacher ce qui passe derrière
  };
  const teintes = { orbites: matieres.orbite.color, soleil: matieres.soleil.color, astres: matieres.astre.color }; // couleurs à suivre
  lireTeintes(teintes);                                                   // couleurs du thème en cours
  const theme = suivreLeTheme();                                          // changements de thème à venir
  const corps = new Map<string, Mesh>();                                  // sphère de chaque astre
  const orbites = new Map<string, Line>();                                // orbite de chaque astre, posée sur son parent
  const enveloppes: [Mesh, Coquille][] = [];                              // atmosphère de chaque astre qui en a une, avec sa sphère
  for (const { id, rayons, trajet, atmosphere } of astres) {   // ordre du catalogue
    const mesh = new Mesh(sphere, id === 'soleil' ? matieres.soleil : matieres.astre);   // sphère de l'astre
    mesh.scale.set(...rayons);                                            // ses trois demi-axes, en km
    espace.add(mesh);                                                     // dans la scène
    corps.set(id, mesh);                                                  // retrouvée à chaque image
    if (atmosphere) {   // Vénus, la Terre et Mars
      const coquille = creerAtmosphere(id, atmosphere, rayons, sphere);   // sa coquille, sur la même sphère unité
      espace.add(coquille.mesh);                                          // dans la scène
      enveloppes.push([mesh, coquille]);                                  // posée à chaque image sur son astre
    }
    if (!trajet) continue;                                                // le Soleil n'a pas d'orbite
    const geometrie = new BufferGeometry().setAttribute('position', new BufferAttribute(trace(trajet, FINESSE), 3));   // tracé autour du parent
    const ligne = new Line(geometrie, matieres.orbite);                   // ligne refermée sur son départ
    espace.add(ligne);                                                    // dans la scène
    orbites.set(id, ligne);                                               // posée à chaque image sur son parent
  }
  const parents = new Map(astres.map(({ id, parent }) => [id, parent]));   // parent de chaque astre
  const vise = astreDeLAdresse(location.pathname, astres.map(({ id }) => id));   // identifiant de l'astre cadré : celui de l'adresse, la Terre à l'accueil
  const cadre = astres.find(({ id }) => id === vise);                     // astre cadré
  const rotation = cadre?.rotation ?? null;                               // sa rotation, quand le serveur la donne
  let globe: Globe | null = cadre && rotation && cadre.couches.length > 0 ? creerGlobe(conteneur, cadre) : null;   // globe CesiumJS, posé sous la toile de three.js
  const rayons: [number, number, number] = globe && cadre ? revolution(cadre.rayons) : (cadre?.rayons ?? [1, 1, 1]);   // ses demi-axes : ceux de son globe quand CesiumJS le dessine
  const boule = corps.get(vise);                                          // sphère de l'astre cadré
  if (globe && boule) {   // CesiumJS dessine l'astre
    boule.material = matieres.globe;                                      // la sphère ne garde que sa profondeur
    boule.renderOrder = -1;                                               // dessinée la première : elle cache ce qui passe derrière le globe
    boule.scale.set(...rayons);                                           // à la forme du globe : sa profondeur cache exactement ce qu'il cache
  }
  const modeles = new Map<string, ModeleCharge>();                        // modèles 3D chargés, par astre
  const enAttente = new Map(astres.flatMap(({ id, modele, rayons: [a, b, c] }) => (modele ? [[id, { adresse: modele.adresse, rayon: Math.max(a, b, c) }] as const] : [])));   // modèles pas encore demandés : chacun l'est quand son astre se voit
  let arretee = false;                                                    // la scène est arrêtée : un modèle arrivé ensuite est libéré
  let modelePret = !cadre?.modele;                                        // l'écran de chargement attend le modèle de l'astre cadré
  const charger = (id: string, adresse: string): void => {   // modèle demandé, posé sur son astre à son arrivée
    void chargerModele(adresse).then((charge) => {   // chargé sans retenir les images
      if (id === vise) modelePret = true;                                 // arrivé ou manquant : l'écran de chargement peut s'effacer
      const mesh = corps.get(id);                                         // sa sphère
      if (!charge || !mesh || arretee) return charge?.liberer();          // manquant, ou arrivé après l'arrêt de la scène : la sphère reste
      mesh.geometry = charge.geometrie;                                   // le modèle remplace la sphère…
      mesh.material = charge.matiere;                                     // … avec sa texture
      mesh.scale.setScalar(1);                                            // en km, comme les demi-axes
      modeles.set(id, charge);                                            // gardé pour la caméra, l'attribution et la libération
    });
  };
  const tours = new Map<string, Rotation>(astres.flatMap(({ id, rotation: tour }) => (tour ? [[id, tour] as const] : [])));   // rotation de chaque astre qui en a une
  const controles = new OrbitControls(camera, renderer.domElement);       // tourner au glisser, zoomer à la molette ou à deux doigts
  controles.enablePan = false;                                            // l'astre cadré reste au centre
  controles.enableDamping = true;                                         // gestes amortis, sans à-coup
  controles.maxDistance = 2e10;                                           // tout le système solaire
  Object.assign(window, { __poser: (lon: number, lat: number, km: number) => { const p = (lat * Math.PI) / 180; const l = (lon * Math.PI) / 180; const r = rayons[0] + km; camera.position.set(r * Math.cos(p) * Math.cos(l), r * Math.cos(p) * Math.sin(l), r * Math.sin(p)); controles.update(); }, __poserAstre: (lon: number, lat: number, km: number) => { const p = (lat * Math.PI) / 180; const l = (lon * Math.PI) / 180; const r = Math.max(...rayons) + km; camera.position.set(r * Math.cos(p) * Math.cos(l), r * Math.cos(p) * Math.sin(l), r * Math.sin(p)).applyQuaternion(orientation).applyQuaternion(repere); controles.update(); }, __trois: () => JSON.stringify({ p: camera.position.toArray().map((v) => +v.toFixed(1)), q: camera.quaternion.toArray().map((v) => +v.toFixed(4)), u: camera.up.toArray(), rendu: renderer.info.render, suivi, boule: boule?.scale.toArray() }), __atmos: enveloppes });   // essai jetable
  let touche = false;                                                     // un geste est en cours
  let finDuGeste = -Infinity;                                             // instant de la fin du dernier geste
  controles.addEventListener('start', () => {   // début d'un geste
    touche = true;                                                        // la caméra bouge
  });
  controles.addEventListener('end', () => {   // fin d'un geste
    touche = false;                                                       // plus de doigt ni de souris
    finDuGeste = performance.now();                                       // l'amorti continue un instant
  });
  renderer.domElement.className = 'absolute top-0 left-0';                // toile sans marge, au-dessus du globe
  conteneur.appendChild(renderer.domElement);                             // la scène prend place sous le HUD
  const reperes = creerReperes(conteneur, astres);                         // repères au-dessus de la toile
  const continents = globe && cadre?.continents ? creerNoms(conteneur, cadre.continents, rayons) : null;   // noms des continents, au-dessus de la toile, posés sur le globe
  let hauteurEcran = conteneur.clientHeight;                              // hauteur de l'écran, en pixels CSS, lue au redimensionnement seulement
  const ajuster = (): void => {   // taille de l'écran et budgets
    const { clientWidth: largeur, clientHeight: hauteur } = conteneur;    // taille du conteneur
    if (!largeur || !hauteur) return;                                     // conteneur pas encore dessiné
    hauteurEcran = hauteur;                                               // gardée pour placer les repères
    renderer.setPixelRatio(renderQuality.resolution(devicePixelRatio));   // résolution accordée par render-quality
    renderer.setSize(largeur, hauteur);                                   // toile à la taille de l'écran
    camera.aspect = largeur / hauteur;                                    // proportions de l'image
    camera.updateProjectionMatrix();                                      // projection recalculée
    globe?.ajuster();                                                     // le globe suit, avec son budget de tuiles
  };
  ajuster();                                                              // première taille
  globe?.teinter(teintes.astres.getStyle());                              // couleur du globe avant ses tuiles
  const orientation = new Quaternion();                                   // de l'astre cadré fixe vers l'écliptique, à l'instant de l'image
  const vers = [new Vector3(), new Vector3(), new Vector3()] as const;    // axes de l'astre cadré, réutilisés
  const base = new Matrix4();                                             // matrice de ces axes, réutilisée
  const tourner = (tour: Rotation, instant: number, cible: Quaternion): void => {   // orientation d'un astre à l'instant donné, de son repère vers l'écliptique
    const [x, y, z] = axes(tour, instant);                                // méridien d'origine, est et pôle
    cible.setFromRotationMatrix(base.makeBasis(vers[0].set(...x), vers[1].set(...y), vers[2].set(...z)));   // les axes en colonnes
  };
  const orienter = (instant: number): void => {   // orientation de l'astre cadré à l'instant donné
    if (rotation) tourner(rotation, instant, orientation);                // sans rotation servie, l'astre reste dans le repère écliptique
  };
  const depart = positions(astres, Date.now());                           // positions de l'ouverture
  orienter(Date.now());                                                   // orientation de l'ouverture
  const soleil = new Vector3(...(depart.get('soleil') ?? ORIGINE)).sub(new Vector3(...(depart.get(vise) ?? ORIGINE))).normalize(); // direction du Soleil
  const demiOuverture = Math.atan(TANGENTE * Math.min(1, camera.aspect));   // demi-angle du côté le plus court de l'écran
  const distance = rayons[0] / Math.sin(Math.atan(PART * Math.tan(demiOuverture)));   // l'astre occupe la moitié du côté le plus court
  const repere = new Quaternion();                                        // de l'écliptique vers le repère de la caméra
  const inverse = new Quaternion();                                       // du repère de la caméra vers l'écliptique
  let suivi = globe !== null;                                             // la caméra tourne avec l'astre cadré : à l'ouverture, elle est dans son périvolume (EF-706)
  if (suivi) repere.copy(orientation).invert();                           // repère de l'astre fixe
  camera.position.copy(soleil.applyAxisAngle(new Vector3(0, 0, 1), Math.PI / 5).setZ(0.35).normalize().multiplyScalar(distance)).applyQuaternion(repere); // côté jour, de biais et un peu au-dessus de l'écliptique
  const observateur = new ResizeObserver(ajuster);                        // écran tourné, fenêtre redimensionnée
  observateur.observe(conteneur);                                         // suit le conteneur
  const desabonner = renderQuality.sAbonner(ajuster);                     // palier thermique changé : nouvelle résolution et nouvelles tuiles
  const absolue = new Vector3();                                          // caméra dans le repère écliptique, centrée sur l'astre cadré
  const dansLAstre = new Vector3();                                       // caméra dans le repère de l'astre cadré fixe
  const ici: Point = [0, 0, 0];                                           // la même, en tableau, pour le globe
  const passage = new Quaternion();                                       // du repère de la caméra vers l'astre fixe
  const fixe = new Quaternion();                                          // de l'écliptique vers l'astre fixe
  const hautAvant = new Vector3();                                        // haut de l'image avant un changement de repère
  const local = new Vector3();                                            // ce haut, vu par la caméra
  const versLImage = new Quaternion();                                    // orientation de la caméra, inversée
  const direction = new Vector3();                                        // vecteur de travail : regard, haut, Soleil
  let pivot = -Infinity;                                                  // début du dernier changement de repère
  let roulis: number | null = null;                                       // angle de l'image à rattraper pendant le pivot, mesuré au premier cadrage
  let mesureGpu = -Infinity;                                              // instant de la dernière mesure du temps GPU
  let premiere: number | null = null;                                     // instant de la première image
  void renderer.setAnimationLoop((instant: number) => {   // à chaque image proposée par le navigateur
    const enMouvement = touche || instant - finDuGeste < AMORTI || instant - pivot < PIVOT || theme.enFondu(instant) || ombreEnFondu(instant);   // geste, amorti, pivot, fondu de thème ou d'ombre
    if (!renderQuality.aDessiner(instant, enMouvement)) return;           // cadence tenue : 60 par seconde, ou 30 et 20 sur téléphone
    const maintenant = Date.now();                                        // instant de l'image
    if (theme.enFondu(instant)) {   // pendant un changement de thème
      lireTeintes(teintes);                                               // couleurs suivies pendant le fondu
      globe?.teinter(teintes.astres.getStyle());                          // le globe aussi, avant ses tuiles
    }
    const places = positions(astres, maintenant);                         // positions de l'instant (EF-101)
    const centre = places.get(vise) ?? ORIGINE;                           // l'astre cadré reste à l'origine : précision maximale près de lui
    const relative = (place: Point | undefined): Point => place ? [place[0] - centre[0], place[1] - centre[1], place[2] - centre[2]] : ORIGINE; // position vue de l'astre cadré
    orienter(maintenant);                                                 // l'astre a tourné depuis l'image précédente
    if (suivi) repere.copy(orientation).invert();                         // la caméra tourne avec lui
    inverse.copy(repere).invert();                                        // retour vers l'écliptique
    absolue.copy(camera.position).applyQuaternion(inverse);               // caméra dans le repère des orbites
    const oeil: Point = [centre[0] + absolue.x, centre[1] + absolue.y, centre[2] + absolue.z];   // caméra dans le repère du Soleil
    const referent = reference(astres, places, oeil);                     // astre le plus lourd le plus proche (EF-106)
    const voulu = globe !== null && referent?.id === vise;                // dans le périvolume de l'astre cadré, la caméra tourne avec lui
    if (voulu !== suivi) {   // la caméra entre dans ce périvolume, ou en sort
      hautAvant.set(0, 1, 0).applyQuaternion(camera.quaternion).applyQuaternion(inverse);   // haut de l'image, dans le repère des orbites
      suivi = voulu;                                                      // nouveau repère
      if (suivi) repere.copy(orientation).invert();                       // l'astre fixe
      else repere.identity();                                             // l'écliptique, fixe par rapport aux étoiles
      inverse.copy(repere).invert();                                      // retour vers l'écliptique
      camera.position.copy(absolue).applyQuaternion(repere);              // la caméra ne bouge pas : seul son repère change
      hautAvant.applyQuaternion(repere);                                  // haut d'avant, dans le nouveau repère
      pivot = instant;                                                    // l'image pivote vers son nouveau haut
      roulis = null;                                                      // angle mesuré après le prochain cadrage
    }
    espace.quaternion.copy(repere);                                       // astres et orbites vus du repère de la caméra
    fixe.copy(orientation).invert();                                      // de l'écliptique vers l'astre fixe
    passage.copy(fixe).multiply(inverse);                                 // du repère de la caméra vers l'astre fixe
    dansLAstre.copy(camera.position).applyQuaternion(passage);            // caméra dans l'astre fixe
    const sous = modeles.get(vise)?.rayon ?? rayonDans(rayons, dansLAstre);   // rayon de l'astre sous la caméra : son ellipsoïde, ou le point le plus éloigné de son modèle
    dansLAstre.toArray(ici);                                              // caméra dans l'astre fixe, en tableau
    const sol = globe ? globe.hauteurDuSol(ici) : 0;                      // relief dessiné sous la caméra, à la hauteur de son fondu
    const altitude = Math.max(camera.position.length() - sous - sol, PLANCHER);   // hauteur au-dessus du sol
    controles.minDistance = sous + sol + PLANCHER;                        // jamais sous le plancher : il suit le relief
    controles.zoomSpeed = altitude / (sous + altitude);                   // chaque cran de molette change l'altitude d'une même part, de l'espace jusqu'au sol
    controles.rotateSpeed = Math.min(1, (TANGENTE * altitude) / (Math.PI * sous));   // le sol suit le doigt, à toute altitude
    controles.update();                                                   // amorti de la caméra
    if (instant - pivot < PIVOT) {   // pivot en cours
      versLImage.copy(camera.quaternion).invert();                        // du repère de la caméra vers l'image
      if (roulis === null) roulis = Math.atan2(-local.copy(hautAvant).applyQuaternion(versLImage).x, local.y);   // angle entre l'ancien haut et le nouveau
      const avance = (instant - pivot) / PIVOT;                           // part du pivot écoulée
      camera.rotateZ(roulis * (1 - avance * avance * (3 - 2 * avance)));  // l'image rejoint son nouveau haut en douceur
    }
    camera.updateMatrixWorld();                                           // matrices de la caméra à jour pour three.js et CesiumJS
    const loin = camera.position.length();                                // distance au centre de l'astre cadré, après le geste
    const referentPlace = referent ? places.get(referent.id) : undefined; // centre de l'astre de référence
    const montres = referent ? affiches(astres, places, referent) : new Set(corps.keys());   // astres de son périvolume (EF-206)
    for (const [id, mesh] of corps) {   // chaque astre
      mesh.position.set(...relative(places.get(id)));                     // à sa place
      mesh.visible = montres.has(id);                                     // hors du périvolume : ni dessiné ni repéré
      const tour = tours.get(id);                                         // sa rotation, quand le serveur la donne
      if (mesh.visible && tour) tourner(tour, maintenant, mesh.quaternion);   // il tourne sur lui-même, avec son globe, son ellipsoïde ou son modèle
    }
    for (const [id, ligne] of orbites) {   // chaque orbite
      ligne.position.set(...relative(places.get(parents.get(id) ?? '')));   // autour de son parent
      ligne.visible = montres.has(id);                                    // avec son astre seulement
    }
    lumiere.position.set(...relative(places.get('soleil')));              // la lumière part du Soleil, même s'il n'est pas affiché
    const ombre = partDOmbre(instant);                                    // part de l'ombre voulue par le bouton Ombre, en fondu (ENF-22)
    lumiere.intensity = Math.PI * ombre;                                  // le Soleil dessine le jour et la nuit…
    ambiante.intensity = Math.PI * (1 - ombre);                           // … ou la lumière ambiante éclaire les astres en entier
    const echelle = hauteurEcran / 2 / TANGENTE;                          // pixels par unité de tangente
    const voit = montres.has(vise) && (Math.max(...rayons) / loin) * echelle >= VISIBLE;   // l'astre cadré se voit lui-même, comme pour son repère
    const montre = globe !== null && voit;                                // son globe est dessiné
    globe?.montrer(montre);                                               // sinon son repère la désigne
    let dessine: Astre | null = null;                                     // astre dont le globe est dessiné à cette image
    if (globe && montre && cadre) {   // globe à dessiner
      const pose = {   // pose de la caméra, recopiée dans le repère de l'astre fixe
        position: dansLAstre.copy(camera.position).applyQuaternion(passage).toArray() as Point,   // place de la caméra
        regard: direction.set(0, 0, -1).applyQuaternion(camera.quaternion).applyQuaternion(passage).toArray() as Point,   // direction du regard
        haut: direction.set(0, 1, 0).applyQuaternion(camera.quaternion).applyQuaternion(passage).toArray() as Point,      // haut de l'image
        ouverture: (OUVERTURE * Math.PI) / 180,                           // ouverture verticale
        proportions: camera.aspect,                                       // largeur sur hauteur
      };
      const versSoleil = direction.set(...relative(places.get('soleil'))).normalize().applyQuaternion(fixe).toArray() as Point; // Soleil vu de l'astre fixe
      if (globe.dessiner(pose, versSoleil, ombre)) {   // globe dessiné, dans son ombre
        dessine = cadre;                                                  // l'attribution de ses données s'affiche (EF-303)
        continents?.placer(pose, altitude, camera.aspect * hauteurEcran, hauteurEcran);   // noms des continents à leur place (EF-312)
      } else {   // globe arrêté par une erreur
        globe.retirer();                                                  // libéré, sans message
        globe = null;                                                     // la scène reprend la main
        if (boule) boule.material = matieres.astre;                       // la sphère se dessine de nouveau
      }
    }
    if (!dessine && cadre && voit && modeles.has(vise)) dessine = cadre;   // son modèle se voit : sa source s'affiche (EF-303)
    if (!dessine) continents?.cacher();                                   // globe absent : ses noms aussi
    absolue.copy(camera.position).applyQuaternion(inverse);               // caméra dans le repère des orbites, après le geste
    for (const [id, { adresse, rayon }] of enAttente) {   // modèles pas encore demandés
      const centre = corps.get(id)?.position;                             // place de l'astre, dans le repère des orbites
      if (!centre || !montres.has(id) || (rayon / centre.distanceTo(absolue)) * echelle < VISIBLE) continue;   // trop petit pour se voir : sa sphère suffit, rien n'est téléchargé
      enAttente.delete(id);                                               // demandé une seule fois
      charger(id, adresse);                                               // son modèle arrive pendant les images suivantes
    }
    for (const [astre, coquille] of enveloppes) coquille.placer(astre, absolue, lumiere.position, ombre, renderQuality.atmosphere, echelle);   // atmosphères sur leur astre, dans sa lumière (EF-406)
    renderer.render(scene, camera);                                       // image dessinée
    premiere ??= instant;                                                 // la première image est dessinée
    if (((!globe || !montre || globe.charge()) && modelePret) || instant - premiere >= ATTENTE) terminer();   // l'écran de chargement s'efface quand le globe a toutes ses tuiles et le modèle est arrivé : leur chargement ne se voit pas (EF-308) ; sans effet ensuite
    reperes.mettreAJour(camera, corps, montres, hauteurEcran);           // repères des astres trop petits pour se voir (EF-105)
    if (referent && referentPlace) publierLaVue({ noms: referent.noms, distance: Math.round(Math.hypot(oeil[0] - referentPlace[0], oeil[1] - referentPlace[1], oeil[2] - referentPlace[2])), globe: dessine }); // distance au kilomètre (EF-106)
    renderQuality.dessinee(instant, enMouvement);                         // mesure de la cadence
    if (webgpu && instant - mesureGpu > MESURE_GPU) {   // une mesure du GPU par seconde
      mesureGpu = instant;                                                // prochaine mesure dans une seconde
      renderer.resolveTimestampsAsync().then((duree) => renderQuality.tempsGpu(duree ?? 0, enMouvement), () => undefined); // temps GPU réel ; sans mesure, rien n'est noté
    }
  });
  return () => {   // arrêt de la scène
    void renderer.setAnimationLoop(null);                                 // plus aucune image
    observateur.disconnect();                                             // plus de suivi de taille
    desabonner();                                                         // plus de suivi des budgets
    theme.arreter();                                                      // plus de suivi du thème
    controles.dispose();                                                  // gestes détachés de la toile
    for (const ligne of orbites.values()) ligne.geometry.dispose();       // tracés libérés
    sphere.dispose();                                                     // sphère libérée
    arretee = true;                                                       // un modèle encore en route sera libéré à son arrivée
    for (const charge of modeles.values()) charge.liberer();              // modèles libérés
    for (const matiere of Object.values(matieres)) matiere.dispose();     // matériaux libérés
    for (const [, coquille] of enveloppes) coquille.liberer();            // atmosphères libérées
    renderer.dispose();                                                   // carte graphique libérée
    renderer.domElement.remove();                                         // toile retirée de la page
    globe?.retirer();                                                     // globe libéré
    reperes.retirer();                                                    // repères retirés
    continents?.retirer();                                                // noms des continents retirés
  };
}
