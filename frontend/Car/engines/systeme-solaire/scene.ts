import { OrbitControls } from 'three/addons/controls/OrbitControls.js';    // caméra de base : tourner et zoomer autour de l'astre cadré
import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PointLight, Scene, SphereGeometry, Vector3 } from 'three/webgpu'; // briques de three.js
import { lireLesAstres, positions, trace, type Point } from '../../Computing/astres.ts';   // listing du serveur et interpolation
import { avancer, ETAPES, terminer } from '../../Fairing/chargement/chargement.ts';   // barre de l'écran de chargement
import { renderQuality } from '../render-quality/render-quality.module.ts';   // budgets et cadence
import { lireTeintes, suivreLeTheme } from './couleurs.ts';                 // couleurs de la palette
import { creerReperes } from './reperes.ts';                                // point et nom des astres trop petits pour se voir
import { creerRendu } from './rendu.ts';                                    // WebGPU, ou WebGL 2
import { affiches, reference } from './visibilite.ts';                     // astre de référence et astres affichés
import { publierLaVue } from './vue.ts';                                    // distance lue par la fenêtre Informations

/** Astre cadré à l'ouverture (EF-108). */
const CADRE = 'terre';

/** Centre du repère, pour un astre absent du listing. */
const ORIGINE: Point = [0, 0, 0];

/** Points du tracé d'une orbite entre deux positions servies : assez pour que l'orbite passe au centre de son astre, même de près. */
const FINESSE = 16;

/** Ouverture verticale de la caméra, en degrés. */
const OUVERTURE = 45;

/** Part du côté le plus court de l'écran occupée par l'astre cadré à l'ouverture. */
const PART = 0.5;

/** Temps pendant lequel la caméra reste en mouvement après un geste, le temps de son amorti (ms). */
const AMORTI = 1000;

/** Écart entre deux mesures du temps GPU (ms). */
const MESURE_GPU = 1000;

/**
 * Lance la scène du système solaire dans le conteneur : chaque astre à sa position de l'instant (EF-101), son orbite (EF-104),
 * son repère (EF-105), la Terre cadrée à l'ouverture (EF-108). Rend la fonction qui arrête tout.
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
  const camera = new PerspectiveCamera(OUVERTURE, 1, 1, 1e11);            // de 1 km à 100 milliards de km
  camera.up.set(0, 0, 1);                                                 // le nord de l'écliptique en haut
  const lumiere = new PointLight(0xffffff, Math.PI, 0, 0);                // le Soleil éclaire sans s'affaiblir avec la distance
  scene.add(lumiere);                                                     // une seule lumière : jour et nuit vrais sur chaque astre
  const sphere = new SphereGeometry(1, 64, 32).rotateX(Math.PI / 2);      // sphère unité, pôles sur l'axe z
  const matieres = {   // matériaux partagés par tous les astres
    astre: new MeshLambertMaterial(),                                     // astre éclairé par le Soleil
    soleil: new MeshBasicMaterial(),                                      // le Soleil brille seul
    orbite: new LineBasicMaterial(),                                      // trait des orbites
  };
  const teintes = { orbites: matieres.orbite.color, soleil: matieres.soleil.color, astres: matieres.astre.color }; // couleurs à suivre
  lireTeintes(teintes);                                                   // couleurs du thème en cours
  const theme = suivreLeTheme();                                          // changements de thème à venir
  const corps = new Map<string, Mesh>();                                  // sphère de chaque astre
  const orbites = new Map<string, Line>();                                // orbite de chaque astre, posée sur son parent
  for (const { id, rayons, trajet } of astres) {   // ordre du catalogue
    const mesh = new Mesh(sphere, id === 'soleil' ? matieres.soleil : matieres.astre);   // sphère de l'astre
    mesh.scale.set(...rayons);                                            // ses trois demi-axes, en km
    scene.add(mesh);                                                      // dans la scène
    corps.set(id, mesh);                                                  // retrouvée à chaque image
    if (!trajet) continue;                                                // le Soleil n'a pas d'orbite
    const geometrie = new BufferGeometry().setAttribute('position', new BufferAttribute(trace(trajet, FINESSE), 3));   // tracé autour du parent
    const ligne = new Line(geometrie, matieres.orbite);                   // ligne refermée sur son départ
    scene.add(ligne);                                                     // dans la scène
    orbites.set(id, ligne);                                               // posée à chaque image sur son parent
  }
  const parents = new Map(astres.map(({ id, parent }) => [id, parent]));   // parent de chaque astre
  const rayon = astres.find(({ id }) => id === CADRE)?.rayons[0] ?? 1;    // rayon de l'astre cadré
  const controles = new OrbitControls(camera, renderer.domElement);       // tourner au glisser, zoomer à la molette ou à deux doigts
  controles.enablePan = false;                                            // l'astre cadré reste au centre
  controles.enableDamping = true;                                         // gestes amortis, sans à-coup
  controles.minDistance = rayon * 1.2;                                    // jamais dans l'astre
  controles.maxDistance = 2e10;                                           // tout le système solaire
  let touche = false;                                                     // un geste est en cours
  let finDuGeste = -Infinity;                                             // instant de la fin du dernier geste
  controles.addEventListener('start', () => {   // début d'un geste
    touche = true;                                                        // la caméra bouge
  });
  controles.addEventListener('end', () => {   // fin d'un geste
    touche = false;                                                       // plus de doigt ni de souris
    finDuGeste = performance.now();                                       // l'amorti continue un instant
  });
  renderer.domElement.className = 'block';                                // toile sans marge, à la taille du conteneur
  conteneur.appendChild(renderer.domElement);                             // la scène prend place sous le HUD
  const reperes = creerReperes(conteneur, astres);                         // repères au-dessus de la toile
  let hauteurEcran = conteneur.clientHeight;                              // hauteur de l'écran, en pixels CSS, lue au redimensionnement seulement
  const ajuster = (): void => {   // taille de l'écran et budgets
    const { clientWidth: largeur, clientHeight: hauteur } = conteneur;    // taille du conteneur
    if (!largeur || !hauteur) return;                                     // conteneur pas encore dessiné
    hauteurEcran = hauteur;                                               // gardée pour placer les repères
    renderer.setPixelRatio(renderQuality.resolution(devicePixelRatio));   // résolution accordée par render-quality
    renderer.setSize(largeur, hauteur);                                   // toile à la taille de l'écran
    camera.aspect = largeur / hauteur;                                    // proportions de l'image
    camera.updateProjectionMatrix();                                      // projection recalculée
  };
  ajuster();                                                              // première taille
  const depart = positions(astres, Date.now());                           // positions de l'ouverture
  const soleil = new Vector3(...(depart.get('soleil') ?? ORIGINE)).sub(new Vector3(...(depart.get(CADRE) ?? ORIGINE))).normalize(); // direction du Soleil
  const demiOuverture = Math.atan(Math.tan(((OUVERTURE / 2) * Math.PI) / 180) * Math.min(1, camera.aspect));   // demi-angle du côté le plus court de l'écran
  const distance = rayon / Math.sin(Math.atan(PART * Math.tan(demiOuverture)));   // l'astre occupe la moitié du côté le plus court
  camera.position.copy(soleil.applyAxisAngle(new Vector3(0, 0, 1), Math.PI / 5).setZ(0.35).normalize().multiplyScalar(distance)); // côté jour, de biais et un peu au-dessus : le relief de la lumière se voit
  const observateur = new ResizeObserver(ajuster);                        // écran tourné, fenêtre redimensionnée
  observateur.observe(conteneur);                                         // suit le conteneur
  const desabonner = renderQuality.sAbonner(ajuster);                     // palier thermique changé : nouvelle résolution
  let mesureGpu = -Infinity;                                              // instant de la dernière mesure du temps GPU
  void renderer.setAnimationLoop((instant: number) => {   // à chaque image proposée par le navigateur
    const enMouvement = touche || instant - finDuGeste < AMORTI || theme.enFondu(instant);   // geste, amorti ou fondu de thème
    if (!renderQuality.aDessiner(instant, enMouvement)) return;           // cadence tenue : 60 par seconde, ou 30 et 20 sur téléphone
    controles.update();                                                   // amorti de la caméra
    if (theme.enFondu(instant)) lireTeintes(teintes);                     // couleurs suivies pendant le fondu
    const places = positions(astres, Date.now());                         // positions de l'instant (EF-101)
    const centre = places.get(CADRE) ?? ORIGINE;                          // l'astre cadré reste à l'origine : précision maximale près de lui
    const relative = (place: Point | undefined): Point => place ? [place[0] - centre[0], place[1] - centre[1], place[2] - centre[2]] : ORIGINE; // position vue de l'astre cadré
    const oeil: Point = [centre[0] + camera.position.x, centre[1] + camera.position.y, centre[2] + camera.position.z];   // caméra dans le repère du Soleil
    const referent = reference(astres, places, oeil);                     // astre le plus lourd le plus proche (EF-106)
    const montres = referent ? affiches(astres, places, referent) : new Set(corps.keys());   // astres de son périvolume (EF-206)
    for (const [id, mesh] of corps) {   // chaque astre
      mesh.position.set(...relative(places.get(id)));                     // à sa place
      mesh.visible = montres.has(id);                                     // hors du périvolume : ni dessiné ni repéré
    }
    for (const [id, ligne] of orbites) {   // chaque orbite
      ligne.position.set(...relative(places.get(parents.get(id) ?? '')));   // autour de son parent
      ligne.visible = montres.has(id);                                    // avec son astre seulement
    }
    lumiere.position.set(...relative(places.get('soleil')));              // la lumière part du Soleil, même s'il n'est pas affiché
    renderer.render(scene, camera);                                       // image dessinée
    terminer();                                                           // première image : l'écran de chargement s'efface ; sans effet ensuite
    reperes.mettreAJour(camera, corps, montres, hauteurEcran);           // repères des astres trop petits pour se voir (EF-105)
    const place = referent ? places.get(referent.id) : undefined;         // centre de l'astre de référence
    if (referent && place) publierLaVue({ noms: referent.noms, distance: Math.round(Math.hypot(oeil[0] - place[0], oeil[1] - place[1], oeil[2] - place[2])) }); // distance au kilomètre (EF-106)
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
    for (const matiere of Object.values(matieres)) matiere.dispose();     // matériaux libérés
    renderer.dispose();                                                   // carte graphique libérée
    renderer.domElement.remove();                                         // toile retirée de la page
    reperes.retirer();                                                    // repères retirés
  };
}
