import type { Astre } from '@contrat/astres';                            // astre dessiné, avec ses couches
import { Cartesian3, Cartographic, CesiumWidget, Color, DirectionalLight, Ellipsoid, type ImageryLayer, PerspectiveFrustum } from 'cesium'; // briques de CesiumJS
import { revolution, type Point } from '../../Computing/astres.ts';    // forme du globe et vecteur de l'espace
import { renderQuality } from '../render-quality/render-quality.module.ts';   // budgets de rendu
import { creerCalque } from './calques/calques.ts';                      // frontières, littoraux, rues et routes
import { fondu, opaciteCalque } from './calques/fondus.ts';              // fondus selon l'altitude
import { creerCouche, creerGrilles } from './imagerie/sources.ts';        // une couche de CesiumJS par source, dans sa grille
import { creerLumieres, creerNuages, creerNuit, NUAGES_DE_NUIT } from './imagerie/voiles.ts';   // lumières de la nuit ou nuit noire, et nuages
import { creerRelief } from './relief/relief.ts';                        // relief posé au zoom

/** Distance au-delà de laquelle CesiumJS ne dessine plus rien, en mètres : plus loin que le périvolume de tout astre solide (celui de la Terre, le plus grand, fait environ 925 000 km). */
const LOIN = 1e10;

/** Altitudes du fondu des sources de pays, en mètres : invisibles au-dessus de la première, entières sous la seconde (EF-301, EF-308). */
const FONDU: readonly [number, number] = [30_000, 12_000];

/** Pose de la caméra dans le repère de l'astre (axes du méridien d'origine, de l'est et du pôle), en km. */
export interface Pose {
  position: Point;      // place de la caméra
  regard: Point;        // direction du regard, vecteur unité
  haut: Point;          // haut de l'image, vecteur unité
  ouverture: number;    // ouverture verticale de la caméra, en radians
  proportions: number;  // largeur de l'écran divisée par sa hauteur
}

/** Globe d'un astre solide, dessiné par CesiumJS sous la scène three.js. */
export interface Globe {
  dessiner(pose: Pose, soleil: Point, ombre: number): boolean;   // dessine une image, l'ombre à la part voulue par le bouton Ombre (0 à 1) ; faux si le globe s'est arrêté et que la scène doit reprendre la main
  charge(): boolean;                              // vrai quand toutes les tuiles de l'image sont arrivées
  hauteurDuSol(position: Point): number;          // hauteur du relief dessiné sous un point du repère de l'astre, en km ; 0 sur un globe lisse ou pas encore chargé
  montrer(visible: boolean): void;                // affiche ou cache le globe sans le détruire
  ajuster(): void;                                // reprend la taille de l'écran et les budgets de render-quality
  teinter(couleur: string): void;                 // couleur du globe là où aucune tuile n'est encore arrivée
  retirer(): void;                                // libère la carte graphique et retire le globe de la page
}

/**
 * Crée le globe d'un astre solide (7.1, engines/astre-solide), le même pour tous (EF-401) : CesiumJS dessine l'ellipsoïde de
 * l'astre et sa première couche, le fond par défaut (EF-204), fusion de ses sources par ordre de priorité, chacune dans sa grille
 * (EF-301), sans aucun service Cesium ion (EF-303), puis ses lumières de la nuit, ou à défaut une nuit noire comme celle de sa
 * sphère three.js (EF-409), et ses nuages (EF-310), ses calques : frontières, littoraux, rues et routes (EF-306), et son relief,
 * qui monte en fondu au zoom (EF-307, ENF-22). Ce qui manque à l'astre n'est pas dessiné. L'ombre, les lumières et les nuages
 * s'effacent en fondu en descendant quand l'astre le demande (EF-311). La caméra et la lumière viennent de la scène three.js,
 * seule source de vérité (chapitre 15). Rend null si CesiumJS ne peut pas démarrer : la scène garde alors sa sphère.
 */
export function creerGlobe(conteneur: HTMLElement, { rayons, couches, calques, relief, ombre }: Astre): Globe | null {
  const cadre = document.createElement('div');                          // place du globe, sous la toile de three.js
  cadre.className = 'pointer-events-none absolute inset-0 [&_.cesium-widget]:size-full [&_canvas]:block [&_canvas]:size-full';   // plein écran ; les gestes vont à la scène ; la feuille de style de CesiumJS n'est pas chargée
  cadre.setAttribute('aria-hidden', 'true');                            // décor : l'astre se lit dans la fenêtre Informations
  conteneur.append(cadre);                                              // avant la toile de three.js : dessous
  const [equateur, , pole] = revolution(rayons);                        // CesiumJS ne dessine que des ellipsoïdes de révolution
  const ellipsoide = new Ellipsoid(equateur * 1000, equateur * 1000, pole * 1000);   // mêmes demi-axes que la sphère de la scène three.js, en mètres
  Ellipsoid.default = ellipsoide;                                       // ellipsoïde par défaut de CesiumJS : quand le relief revient à sa hauteur réelle, les volumes des carreaux sont recalculés sur lui ; resté WGS84, il les poserait à la taille de la Terre et le globe d'un autre astre disparaîtrait de près
  let widget: CesiumWidget;                                             // globe de CesiumJS
  try {   // CesiumJS refuse de démarrer sans WebGL
    widget = new CesiumWidget(cadre, {   // globe seul, sans décor
      ellipsoid: ellipsoide,                                            // l'astre servi, pas l'ellipsoïde WGS84
      baseLayer: false,                                                 // pas d'imagerie par défaut : elle viendrait de Cesium ion
      skyBox: false,                                                    // ni étoiles, ni Soleil, ni Lune : three.js dessine l'espace
      skyAtmosphere: false,                                             // l'atmosphère sera dessinée par three.js (EF-406)
      scene3DOnly: true,                                                // ni carte plane ni vue Columbus : moins de mémoire
      useDefaultRenderLoop: false,                                      // la scène three.js commande chaque image
      showRenderLoopErrors: false,                                      // aucun message à l'écran (ENF-21)
      useBrowserRecommendedResolution: false,                           // la résolution vient de render-quality
      msaaSamples: renderQuality.lissage ? 4 : 1,                       // lissage des bords selon le profil
      contextOptions: { webgl: { alpha: true } },                       // toile transparente : la scène et le fond de la page passent autour du globe
      creditContainer: document.createElement('div'),                   // crédits de CesiumJS hors de la page : l'interface affiche son propre lien d'attribution
      creditViewport: document.createElement('div'),                    // de même pour leur fenêtre détaillée
    });
  } catch {   // pas de WebGL, ou WebGL refusé
    cadre.remove();                                                     // rien ne reste dans la page
    return null;                                                        // la scène garde sa sphère, sans message
  }
  const { scene } = widget;                                             // scène de CesiumJS
  Object.assign(window, { __cesium: widget });   // essai jetable
  scene.renderError.addEventListener((_s: unknown, e: unknown) => { const w = window as unknown as { __erreurs?: string[] }; (w.__erreurs ??= []).push(String((e as Error)?.stack ?? e).slice(0, 1500)); });   // essai jetable
  let arrete = false;                                                   // vrai après une erreur de rendu : le globe ne dessine plus
  scene.renderError.addEventListener(() => {   // erreur pendant une image (contexte perdu, mémoire)
    arrete = true;                                                      // la scène reprend la main à la prochaine image
  });
  scene.backgroundColor = new Color(0, 0, 0, 0);                        // fond transparent
  scene.screenSpaceCameraController.enableInputs = false;               // la caméra obéit à la scène three.js, pas aux gestes de CesiumJS
  scene.globe.showGroundAtmosphere = false;                             // pas de halo de CesiumJS sur le sol
  scene.globe.enableLighting = true;                                    // jour et nuit vrais, comme sur les autres astres ; leur part est réglée à chaque image
  scene.globe.preloadSiblings = false;                                  // seules les tuiles du champ de la caméra sont chargées (EF-309)
  if (relief) scene.globe.terrainProvider = creerRelief(relief, ellipsoide);   // relief réel, demandé au zoom seulement (EF-307)
  const lumiere = new DirectionalLight({ direction: new Cartesian3(1, 0, 0) });   // lumière du Soleil, orientée à chaque image
  scene.light = lumiere;                                                // remplace le Soleil calculé par CesiumJS : une seule source de vérité
  const camera = scene.camera;                                          // caméra de CesiumJS, recopiée de celle de three.js
  const frustum = camera.frustum instanceof PerspectiveFrustum ? camera.frustum : new PerspectiveFrustum();   // projection en perspective
  camera.frustum = frustum;                                             // toujours en perspective
  frustum.far = LOIN;                                                   // l'astre reste dessiné jusqu'au bord de son périvolume
  const [fond] = couches;                                               // fond par défaut : la première couche servie (EF-204)
  const grilles = creerGrilles(ellipsoide);                             // grilles des tuiles, posées sur l'astre
  const pays: ImageryLayer[] = [];                                      // couches des sources de pays, en fondu selon l'altitude
  const traits = calques.find((calque) => calque.id !== 'rues')?.adresse ?? null;   // frontières et littoraux : leurs pays retirent la terre de la carte marine
  for (const source of [...(fond?.sources ?? [])].reverse()) {   // de la moins prioritaire, dessous, à la plus prioritaire, dessus : une seule couche à l'écran
    const couche = creerCouche(source, grilles, traits);                // couche réglée, dans sa grille
    widget.imageryLayers.add(couche);                                   // posée sur les précédentes
    if (source.emprise) pays.push(couche);                              // source d'un pays
  }
  const nuit = ombre?.lumieres ? creerLumieres(ombre.lumieres, grilles['web-mercator']) : creerNuit(ellipsoide);   // lumières de la nuit sur le fond ; sans elles, une nuit noire
  const nuages = ombre?.nuages ? creerNuages(ombre.nuages, ellipsoide) : null;          // nuages fixes, sur la nuit
  for (const voile of [nuit, nuages]) if (voile) widget.imageryLayers.add(voile);      // sous les calques, qui restent lisibles
  const poses = calques.map((calque) => {   // calques, de dessous à dessus, sur le fond (EF-306)
    const couche = creerCalque(calque, grilles['web-mercator']);        // couche du calque, cachée d'abord
    widget.imageryLayers.add(couche);                                   // posée sur le fond et les calques précédents
    return { calque, couche };                                          // gardés ensemble pour le fondu
  });
  const sol = new Cartographic();                                       // point du sol sous la caméra, réutilisé
  const ici = new Cartesian3();                                         // point dont on cherche le sol, réutilisé
  const dessous = new Cartographic();                                   // son pied sur l'ellipsoïde, réutilisé
  const globe: Globe = {   // globe prêt
    dessiner({ position, regard, haut, ouverture, proportions }, soleil, part) {   // une image
      if (arrete) return false;                                         // globe arrêté : la scène reprend sa sphère
      Cartesian3.fromElements(position[0] * 1000, position[1] * 1000, position[2] * 1000, camera.position);   // place de la caméra, en mètres
      Cartesian3.fromElements(regard[0], regard[1], regard[2], camera.direction);   // direction du regard
      Cartesian3.fromElements(haut[0], haut[1], haut[2], camera.up);    // haut de l'image
      Cartesian3.cross(camera.direction, camera.up, camera.right);      // droite de l'image
      frustum.fov = proportions > 1 ? 2 * Math.atan(Math.tan(ouverture / 2) * proportions) : ouverture;   // CesiumJS règle l'ouverture du plus grand côté
      Cartesian3.fromElements(-soleil[0], -soleil[1], -soleil[2], lumiere.direction);   // la lumière part du Soleil vers l'astre
      const altitude = ellipsoide.cartesianToCartographic(camera.position, sol)?.height ?? 0;   // altitude de la caméra au-dessus de l'ellipsoïde
      const alpha = fondu(altitude, FONDU);                             // opacité des sources de pays à cette altitude
      if (relief) scene.verticalExaggeration = fondu(altitude, relief.apparition);   // relief plat de loin, réel de près : il monte sans à-coup (ENF-22), un seul niveau (EF-1204)
      const loin = ombre ? 1 - fondu(altitude, ombre.disparition) : 1;  // ombre et nuages entiers de loin, effacés en descendant (EF-311)
      const sombre = loin * part;                                       // part de l'ombre : le zoom et le bouton Ombre (6.5)
      const centre = Cartesian3.magnitude(camera.position);             // distance de la caméra au centre, mesurée comme CesiumJS mesure son fondu
      scene.globe.lightingFadeOutDistance = centre * (1 - sombre);      // bornes du fondu de l'éclairage posées autour de la caméra :
      scene.globe.lightingFadeInDistance = centre * (2 - sombre);       // CesiumJS ombre le globe de cette part exactement
      nuit.alpha = sombre;                                              // lumières ou nuit noire : avec l'ombre, jamais sans elle
      nuit.show = sombre > 0;                                           // invisible : aucune tuile demandée
      if (nuages) {   // nuages fixes
        nuages.alpha = loin;                                            // effacés en descendant ; le bouton Ombre les garde
        nuages.show = loin > 0;                                         // invisibles : rien à dessiner
        nuages.nightAlpha = 1 - sombre * (1 - NUAGES_DE_NUIT);          // discrets dans l'ombre, entiers sans elle
      }
      for (const couche of pays) {   // chaque source de pays
        couche.alpha = alpha;                                           // fondu
        couche.show = alpha > 0;                                        // invisible : aucune tuile demandée
      }
      for (const { calque, couche } of poses) {   // chaque calque (4.1 : l'altitude seule décide)
        couche.alpha = opaciteCalque(calque, altitude);                 // apparition ou disparition en fondu
        couche.show = couche.alpha > 0;                                 // invisible : aucune tuile demandée
      }
      widget.render();                                                  // image dessinée ; une erreur passe par renderError
      return !arrete;                                                   // faux si cette image a échoué
    },
    charge() {   // tuiles de l'image
      return scene.globe.tilesLoaded;                                   // plus aucune tuile en chargement
    },
    hauteurDuSol([x, y, z]) {   // sol sous un point
      if (!relief || scene.verticalExaggeration === 0) return 0;        // globe lisse
      const lieu = ellipsoide.cartesianToCartographic(Cartesian3.fromElements(x * 1000, y * 1000, z * 1000, ici), dessous);   // longitude et latitude du point
      const hauteur = lieu ? scene.globe.getHeight(lieu) : undefined;   // altitude du carreau dessiné à cet endroit, s'il est chargé
      return ((hauteur ?? 0) * scene.verticalExaggeration) / 1000;      // en km, à la hauteur où le fondu le pose
    },
    montrer(visible) {   // globe affiché ou non
      cadre.classList.toggle('invisible', !visible);                    // caché sans changer de taille : il reprend aussitôt
    },
    ajuster() {   // écran redimensionné ou budgets changés
      widget.resolutionScale = renderQuality.resolution(devicePixelRatio) / devicePixelRatio;   // même résolution que la scène three.js
      scene.globe.maximumScreenSpaceError = renderQuality.tuiles;       // détail des tuiles accordé par render-quality
      widget.resize();                                                  // toile à la taille de l'écran
    },
    teinter(couleur) {   // thème changé
      scene.globe.baseColor = Color.fromCssColorString(couleur) ?? scene.globe.baseColor;   // couleur des astres sans carte, le temps que les tuiles arrivent
    },
    retirer() {   // arrêt de la scène
      widget.destroy();                                                 // carte graphique libérée
      cadre.remove();                                                   // globe retiré de la page
    },
  };
  globe.ajuster();                                                      // première taille et premiers budgets
  return globe;                                                         // globe prêt à dessiner
}
