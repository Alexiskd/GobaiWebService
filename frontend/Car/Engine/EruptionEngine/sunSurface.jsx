// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe les matériaux à nœuds de WebGPURenderer (fonctionnent aussi en WebGL 2).
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
// Importe les nœuds TSL utilisés.
import { Break, Discard, Fn, If, Loop, PI, abs, clamp, dot, float, instancedBufferAttribute, length, max, mix, mod, modelNormalMatrix, modelViewMatrix, normalLocal, normalize, positionLocal, positionViewDirection, pow, sin, smoothstep, step, uniform, uniformArray, uv, vec3, vec4 } from 'three/tsl';
// Importe le bruit de valeur (le même que les nuages).
import { cNoise } from '../AstreSolideEngine/AtmosphereEngine/atmosphereClouds.jsx';
// Importe les constantes et les calculs des éruptions, depuis sunSurfaceMath.
import { ERUPTION_BURST_S, ERUPTION_GRAVITY, MAX_SITES, buildEruptionAttributes, eruptionSites } from './sunSurfaceMath.jsx';

// Soleil modélisé en 3D : une surface animée (cellules de convection, granulation, filaments sombres, régions actives) et des
// éruptions (gerbes de matière projetées depuis les régions actives, qui montent en arche puis retombent).
// Tout est calculé par la carte graphique : la surface par un bruit procédural (aucune image à télécharger), les
// éruptions par une formule balistique évaluée dans le shader à partir du temps (voir sunSurfaceMath.jsx). Le
// processeur ne fait rien à chaque image, à part donner l'heure. Tout est exprimé dans le repère du Soleil (axe y =
// pôle nord) : la surface et les éruptions tournent avec lui.

/**
 * FBM du Soleil en TSL (migration WebGPU) : même bruit de valeur que les nuages (cNoise), normalisé par la somme des
 * amplitudes, 5 octaves. Fonction écrite une seule fois dans le shader.
 */
// Déclare sFbm (nœud : p).
const sFbm = /*@__PURE__*/ Fn(([p0]) => {
  // Amplitude, somme, total des amplitudes et point courant.
  const a = float(0.5).toVar(), s = float(0).toVar(), n = float(0).toVar(), p = vec3(p0).toVar();
  // Cinq octaves (début).
  Loop(5, () => {
    // Ajoute le bruit.
    s.addAssign(a.mul(cNoise(p))); n.addAssign(a);
    // Fréquence doublée, décalée ; amplitude divisée par deux.
    p.assign(p.mul(2.03).add(vec3(1.7, 9.2, 3.1))); a.mulAssign(0.5);
  // Fin de l'octave.
  });
  // Somme normalisée.
  return s.div(n);
// Fin de sFbm.
}).setLayout({ name: 'sFbm', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });

/**
 * Pixel de la surface du Soleil, en TSL : cellules de convection, granulation, filaments sombres, assombrissement du
 * bord, régions actives (taches brillantes et pieds d'éruption). Mêmes calculs que l'ancien GLSL.
 * @param {object} n nœuds : time, burst, siteCount, siteDir (tableau vec3), siteCycle (tableau vec2)
 */
// surfaceFragment : le pixel (début).
const surfaceFragment = (n) => Fn(() => {
  // Point de la sphère unité et temps lent.
  const p = normalize(positionLocal).toVar(), t = n.time.mul(0.04).toVar();
  // Cellules et grains.
  const cells = sFbm(p.mul(6).add(vec3(0, t, 0))).toVar(), grains = sFbm(p.mul(28).add(vec3(t.mul(2), 0, t.negate()))).toVar();
  // Chaleur.
  const heat = cells.mul(0.6).add(grains.mul(0.4)).toVar();
  // Filaments sombres hors des cellules chaudes.
  const filament = float(1).sub(smoothstep(0, 0.03, abs(sFbm(p.mul(3.2).add(vec3(11, t.mul(-0.3), 5))).sub(0.5)))).mul(float(1).sub(smoothstep(0.44, 0.5, cells)));
  // Cosinus de l'angle de vue (assombrissement du bord).
  const mu = max(dot(normalize(modelNormalMatrix.mul(normalLocal)), positionViewDirection), 0).toVar();
  // Couleur selon la chaleur.
  const col = mix(vec3(0.36, 0.05, 0), vec3(0.92, 0.3, 0.03), smoothstep(0.38, 0.52, heat)).toVar();
  // Plus chaud : orangé clair.
  col.assign(mix(col, vec3(1, 0.6, 0.12), smoothstep(0.54, 0.68, heat)));
  // Filaments et bord.
  col.mulAssign(mix(1, 0.3, filament)); col.mulAssign(pow(mu, 0.5).mul(0.28).add(0.72));
  // Lueur des régions et éruptions.
  const glow = float(0).toVar(), flare = float(0).toVar();
  // Chaque région (début).
  Loop(MAX_SITES, ({ i }) => {
    // Au-delà des régions posées : fin.
    If(float(i).greaterThanEqual(n.siteCount), () => { Break(); });
    // Cycle de la région : période (x) et décalage (y).
    const cyc = n.siteCycle.element(i);
    // Âge dans le cycle.
    const a = mod(n.time.sub(cyc.y), cyc.x).toVar();
    // Enveloppe de la gerbe.
    const env = smoothstep(0, 0.5, a).mul(float(1).sub(smoothstep(n.burst, n.burst.add(4), a))).toVar();
    // Proximité du point à la région.
    const d = dot(p, n.siteDir.element(i)).toVar();
    // Tache brillante.
    glow.addAssign(smoothstep(0.965, 0.998, d).mul(grains.mul(0.9).add(0.35)).mul(env.add(0.55)));
    // Pied d'éruption.
    flare.addAssign(env.add(0.25).mul(smoothstep(0.994, 0.9997, d)));
  // Fin des régions.
  });
  // Lueurs ajoutées et liseré rouge au bord.
  col.addAssign(vec3(1, 0.7, 0.18).mul(glow)); col.addAssign(vec3(1, 0.92, 0.7).mul(flare)); col.addAssign(vec3(1, 0.3, 0.05).mul(pow(float(1).sub(mu), 2.5)).mul(0.6));
  // Le pixel.
  return vec4(col, 1);
// Fin du pixel.
})();

/**
 * Matériau des grains d'éruption, en TSL : trajectoire balistique calculée à partir du temps (position du sprite),
 * taille selon la distance, couleur selon la chaleur. Mêmes calculs que les anciens shaders GLSL.
 * @param {object} n nœuds : time, gravity, radius, pixels
 * @param {object} attrs attributs par grain (InstancedBufferAttribute) : position, slide, launch, cycle
 */
// eruptionMaterial : le matériau (début).
function eruptionMaterial(n, attrs) {
  // Attributs du grain.
  const foot0 = instancedBufferAttribute(attrs.position), slide = instancedBufferAttribute(attrs.slide);
  // Lancement (vitesse, glissement, retard, taille) et cycle (période, décalage).
  const launch = instancedBufferAttribute(attrs.launch), cycle = instancedBufferAttribute(attrs.cycle);
  // Âge dans le cycle, durée du vol et vivant (1) ou non (0).
  const age = mod(n.time.sub(cycle.y).sub(launch.z), cycle.x);
  // Durée du vol.
  const flight = launch.x.mul(2).div(n.gravity);
  // Vivant tant que l'âge ne dépasse pas la durée du vol.
  const alive = step(age, flight);
  // Hauteur (en rayons).
  const h = max(launch.x.mul(age).sub(n.gravity.mul(0.5).mul(age).mul(age)), 0);
  // Direction : pied du grain, glissé le long de la surface.
  const dir = normalize(normalize(foot0).add(slide.mul(launch.y).mul(age)));
  // Position du grain dans le repère du Soleil.
  const pos = dir.mul(n.radius).mul(h.mul(alive).add(1));
  // Taille à l'écran (pixels CSS).
  const size = launch.w.mul(0.017).mul(n.radius).mul(n.pixels).div(max(modelViewMatrix.mul(vec4(pos, 1)).z.negate(), 1e-6));
  // Avancement du vol (0 → 1).
  const k = clamp(age.div(flight), 0, 1);
  // Opacité : vivant, monte puis descend, s'efface quand le grain est trop petit.
  const vAlpha = alive.mul(sin(k.mul(PI))).mul(smoothstep(0.4, 1.4, size));
  // Le matériau : transparent, additif, sans écriture de la profondeur ; taille fixée en pixels.
  const material = new PointsNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false });
  // Position du grain.
  material.positionNode = pos;
  // Taille (0 si mort).
  material.sizeNode = alive.mul(clamp(size, 1, 48));
  // Pixel (début).
  material.fragmentNode = Fn(() => {
    // Distance au centre du sprite (0 au centre, 1 au bord).
    const d = length(uv().sub(0.5)).mul(2);
    // Bord adouci.
    const soft = float(1).sub(smoothstep(0, 1, d)).toVar();
    // Trop faible : rien.
    If(vAlpha.mul(soft).lessThan(0.004), () => { Discard(); });
    // Chaleur : 1 au départ, 0 à la fin du vol.
    const heat = float(1).sub(k).toVar();
    // Rouge → orangé → blanc chaud.
    const col = mix(mix(vec3(0.85, 0.12, 0.02), vec3(1, 0.55, 0.12), smoothstep(0, 0.5, heat)), vec3(1, 0.95, 0.75), smoothstep(0.6, 1, heat));
    // Le pixel.
    return vec4(col, vAlpha.mul(soft));
  // Fin du pixel.
  })();
  // Le matériau.
  return material;
// Fin de eruptionMaterial.
}

/**
 * Crée le Soleil de rayon `radius` (unités de la scène) : renvoie le maillage de la surface, auquel les éruptions
 * sont rattachées (`mesh.userData.eruptions`). Les éruptions ne sont dessinées que si le Soleil fait au moins
 * 24 pixels de rayon à l'écran.
 *
 * Les régions sont simulées au départ (eruptionSites), et `mesh.userData.setEruptionSites(sites)` les remplace par
 * les régions actives réelles quand le moteur les reçoit du serveur ; `setEruptionSites(null)` ramène les simulées.
 */
// Déclare et exporte createSunSurface : le rayon du Soleil.
export function createSunSurface(radius) {
  // Nombre de régions affichées : 8, sur tous les appareils.
  const siteBudget = MAX_SITES;
  // Régions simulées, utilisées jusqu'à l'arrivée des régions réelles et en cas de panne du serveur.
  const fallbackSites = eruptionSites(siteBudget);
  // Régions affichées à cet instant : les simulées au départ, remplacées par setSites.
  let sites = fallbackSites;
  // Directions des régions pour le shader : toujours MAX_SITES cases, les cases en trop restent à zéro.
  const siteDir = Array.from({ length: MAX_SITES }, () => new THREE.Vector3());
  // Cycles des régions : période et décalage (période de 1 pour les cases vides, jamais lues).
  const siteCycle = Array.from({ length: MAX_SITES }, () => new THREE.Vector2(1, 0));
  // Le temps, partagé par la surface et les éruptions (nœud uniform).
  const timeU = uniform(0);
  // Nombre de régions posées (nœud uniform).
  const siteCount = uniform(siteBudget);

  // Maillage de la surface (début).
  const mesh = new THREE.Mesh(
    // Géométrie : une sphère au rayon du Soleil.
    new THREE.SphereGeometry(radius, 64, 48),
    // Matériau à nœuds : le pixel calculé (temps, durée d'une gerbe, régions actives).
    Object.assign(new MeshBasicNodeMaterial(), { fragmentNode: surfaceFragment({ time: timeU, burst: uniform(ERUPTION_BURST_S), siteCount, siteDir: uniformArray(siteDir, 'vec3'), siteCycle: uniformArray(siteCycle, 'vec2') }) })
  // Fin du maillage.
  );

  // Nombre de grains par région : 320.
  const perSite = 320;
  // Les tableaux sont dimensionnés pour MAX_SITES régions une fois pour toutes : le nombre de régions réelles
  // change à chaque mise à jour, mais la mémoire de la carte graphique, elle, n'est allouée qu'ici.
  // declareAttribute : déclare un attribut de la taille maximale, mis à jour en place.
  const declareAttribute = (name, size) => {
    // L'attribut, vide au départ.
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SITES * perSite * size), size);
    // Il sera réécrit de temps en temps : la carte graphique en est avertie.
    attribute.setUsage(THREE.DynamicDrawUsage);
    // Et on le rend, pour pouvoir le remplir (attribut par instance : un sprite par grain).
    return attribute;
  // Fin de declareAttribute.
  };
  // Point de départ de chaque grain.
  const positionAttribute = declareAttribute('position', 3);
  // Direction de départ le long de la surface.
  const slideAttribute = declareAttribute('slide', 3);
  // Paramètres de lancement.
  const launchAttribute = declareAttribute('launch', 4);
  // Période et décalage de la région.
  const cycleAttribute = declareAttribute('cycle', 2);
  // Échelle en pixels CSS de l'écran, mise à jour avant chaque rendu (le matériau multiplie la taille par la densité).
  const pixels = uniform(1000);
  // Les éruptions : un sprite instancié par grain (WebGPU ne dessine que des points d'un pixel) (début).
  const eruptions = new THREE.Sprite(eruptionMaterial({ time: timeU, gravity: uniform(ERUPTION_GRAVITY), radius: uniform(radius), pixels }, { position: positionAttribute, slide: slideAttribute, launch: launchAttribute, cycle: cycleAttribute }));
  // Jamais écartées par le test de visibilité (les grains bougent dans le shader).
  eruptions.frustumCulled = false;
  // Les grains ne se cliquent pas : seul le Soleil répond au clic.
  eruptions.raycast = () => {};

  /**
   * Pose les régions actives : remplit les tableaux des grains et les variables du shader de la surface. Une liste
   * vide ou absente ramène les régions simulées, pour que le Soleil continue d'éclater quand le serveur ne répond
   * pas. Appelée au départ, puis à chaque arrivée des régions réelles (toutes les quinze minutes) : jamais à
   * chaque image, car elle réécrit les tableaux des grains.
   */
  // Déclare setSites : la liste des régions.
  const setSites = (next) => {
    // Les régions à poser : celles reçues, bornées au budget, ou les simulées à défaut.
    sites = next?.length ? next.slice(0, siteBudget) : fallbackSites;
    // Les tableaux des grains de ces régions.
    const grains = buildEruptionAttributes(sites, perSite, radius);
    // Recopie chacun des quatre tableaux au début de l'attribut correspondant.
    for (const [attribute, data] of [[positionAttribute, grains.position], [slideAttribute, grains.tangent], [launchAttribute, grains.launch], [cycleAttribute, grains.cycle]]) {
      // Les valeurs sont écrites au début du tableau de l'attribut.
      attribute.array.set(data);
      // La carte graphique renvoie le tableau au prochain rendu.
      attribute.needsUpdate = true;
    // Fin de la boucle des attributs.
    }
    // Seuls les grains des régions posées sont dessinés : les cases au-delà sont ignorées.
    eruptions.count = grains.count;
    // Nombre de régions lu par le shader de la surface, pour les taches sombres et les pieds d'éruption.
    siteCount.value = sites.length;
    // Pour chaque case de région (début).
    for (let i = 0; i < MAX_SITES; i++) {
      // La direction de la région, ou zéro pour une case vide.
      siteDir[i].set(...(sites[i]?.dir || [0, 0, 0]));
      // Sa période et son décalage ; une période de 1 pour une case vide, jamais lue.
      siteCycle[i].set(sites[i]?.period || 1, sites[i]?.offset || 0);
    // Fin de la boucle.
    }
  // Fin de setSites.
  };
  // Pose les régions simulées : le Soleil éclate dès la première image, sans attendre le serveur.
  setSites(null);
  // Range setSites dans userData : le moteur l'appelle quand les régions réelles arrivent.
  mesh.userData.setEruptionSites = setSites;
  // Rattache les éruptions au Soleil : elles le suivent et tournent avec lui.
  mesh.add(eruptions);
  // Les range dans userData.
  mesh.userData.eruptions = eruptions;

  // Instant de création, en millisecondes.
  const start = performance.now();
  // Vecteur de travail : position du Soleil dans le repère de la caméra.
  const view = new THREE.Vector3();
  // Vecteur de travail : taille du rendu.
  const bufferSize = new THREE.Vector2();
  // Avant chaque rendu de la surface (début).
  mesh.onBeforeRender = (renderer, scene, camera) => {
    // Temps écoulé depuis la création, en secondes.
    timeU.value = (performance.now() - start) / 1000;
    // Échelle en pixels de l'image : pixels couverts par une unité de la scène placée à une unité de la caméra.
    const devicePixels = renderer.getDrawingBufferSize(bufferSize).y / (2 * Math.tan((camera.fov * Math.PI) / 360));
    // La même en pixels CSS, pour la taille des grains (le matériau la multiplie par la densité de pixels).
    pixels.value = devicePixels / (renderer.getPixelRatio?.() || 1);
    // Distance du Soleil à la caméra.
    const distance = view.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).length() || 1;
    // Éruptions dessinées seulement si le Soleil fait au moins 24 pixels de rayon : de loin, elles ne se verraient pas.
    eruptions.visible = (radius * devicePixels) / distance >= 24;
  // Fin du traitement avant rendu.
  };
  // Fonction de libération rangée dans userData : libère les deux géométries et les deux matériaux.
  mesh.userData.dispose = () => { mesh.geometry.dispose(); mesh.material.dispose(); eruptions.material.dispose(); };
  // Renvoie le maillage.
  return mesh;
// Fin de createSunSurface.
}
