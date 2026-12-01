// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe la table des atmosphères, le rayon des nuages, les paramètres de diffusion et le fondu des nuages simulés, depuis atmosphereData.
import { ATMOSPHERES, atmosphereZoomFade, cloudRadiusFactor, scatterParams, simCloudFade } from './atmosphereData.jsx';
// Importe le matériau à nœuds de WebGPURenderer (fonctionne aussi en WebGL 2).
import { MeshBasicNodeMaterial } from 'three/webgpu';
// Importe les nœuds TSL des nuages et de la coquille, depuis atmosphereShaders.
import { earthCloudNodes, shellNodes, venusCloudNodes } from './atmosphereShaders.jsx';
// Importe le pont des uniforms partagés (objets { value }) vers TSL.
import { sharedUniforms } from '../../shared/lib/three/tslUniforms.js';
// Importe la somme des amplitudes du bruit et la qualité des shaders, depuis powerSaver.
import { QUALITY, fbmNorm } from '../PerfEngine/powerSaver.jsx';
// Importe la taille de la texture de vent, l'état de l'animation, le contrôle d'une grille et la construction de la texture, depuis weatherFlow.
import { WIND_TEXTURE_HEIGHT, WIND_TEXTURE_WIDTH, flowState, windTexels } from '../weatherFlow.jsx';

// Atmosphère d'une planète solide (voir atmosphereData.jsx) :
//  - une coquille au sommet de l'atmosphère, dont le shader calcule la lumière du Soleil diffusée par l'air le long de
//    chaque rayon de vue (Rayleigh + Mie, atmosphereScatter.jsx) et l'ajoute à l'image : liseré au limbe, voile sur
//    le disque, ciel vu du sol ;
//  - pour Vénus, la couche de nuages opaque qui cache le sol ; pour la Terre, des nuages simulés semi-transparents
//    (motifs calculés, atmosphereClouds.jsx) ;
//  - le mouvement de la météo : les nuages de la Terre suivent le vent (weatherFlow.jsx), ceux de Vénus font le tour
//    de la planète (super-rotation), tous deux en accéléré.
// Même direction du Soleil (`sunV`, repère caméra) et même réglage « Ombre » (`shade`) que les cartes de l'astre.

// Intensité du Soleil dans le calcul de diffusion : 14.
const SUN_INTENSITY = 14;   // éclat du Soleil dans le calcul de diffusion
// Part du voile gardée devant le sol : 0,15.
const DISC_GAIN = 0.15;     // part du voile gardée devant le sol, pour ne pas délaver les cartes
// Perspective aérienne (Terre) : moitié du voile devant le sol, le fond étant en plus atténué par l'air. Le mélange se
// fait sur les couleurs de l'écran (déjà corrigées en gamma) : le voile entier y serait surestimé et délaverait les
// déserts et les mers ; la moitié rend le bleu du disque et du limbe des photos prises depuis l'espace (DSCOVR, ISS).
const AERIAL_DISC_GAIN = 0.5;
// Accélération de la super-rotation de Vénus : 2880 fois.
const SUPER_ROTATION_ACCELERATION = 2880; // Vénus : un tour de nuages (4 jours) en 2 minutes d'écran
// Distance, en rayons de l'astre, au-delà de laquelle la coquille n'est plus dessinée : 400.
const MAX_VIEW_RADII = 400; // au-delà, l'astre ne fait que quelques pixels : la coquille n'est plus dessinée

// Vecteur de travail.
const tmp = new THREE.Vector3();

/** Texture du champ de vent (weatherFlow.jsx) : le modèle de circulation générale quand la grille est absente. */
// windTexture : la texture du champ de vent à partir d'une grille (début).
function windTexture(grid) {
  // Texture de données RGBA, un octet par composante, à la taille de la texture de vent.
  const texture = new THREE.DataTexture(windTexels(grid), WIND_TEXTURE_WIDTH, WIND_TEXTURE_HEIGHT, THREE.RGBAFormat, THREE.UnsignedByteType);
  // Répétition horizontale : la longitude boucle.
  texture.wrapS = THREE.RepeatWrapping;
  // Pas de répétition verticale.
  texture.wrapT = THREE.ClampToEdgeWrapping;
  // Filtre d'agrandissement linéaire.
  texture.magFilter = THREE.LinearFilter;
  // Filtre de réduction linéaire.
  texture.minFilter = THREE.LinearFilter;
  // Signale à three.js que la texture est à envoyer.
  texture.needsUpdate = true;
  // La renvoie.
  return texture;
// Fin de windTexture.
}


/**
 * Matériau à nœuds (migration WebGPU) : `fragment` (nœud vec4 : couleur et opacité) devient le pixel dessiné ; les
 * uniforms `{ value }` restent dans `userData.uniforms`, où le code les modifie comme avant (fondu, vent, mode couche).
 */
// nodeMaterial : les uniforms, le nœud du pixel et les options du matériau (début).
function nodeMaterial(uniforms, fragment, options) {
  // Matériau sans éclairage de three.js.
  const material = new MeshBasicNodeMaterial(options);
  // Pixel calculé par les nœuds.
  material.fragmentNode = fragment;
  // Uniforms accessibles (ancien `material.uniforms`).
  material.userData.uniforms = uniforms;
  // Le matériau.
  return material;
// Fin de nodeMaterial.
}

/**
 * Atmosphère de l'astre `id` (rayon `radius` en unités de la scène), à ajouter au groupe de l'astre.
 * `uniforms` : uniforms partagés de ses cartes (TileManager.uniforms). Renvoie null si l'astre n'en a pas de modélisée.
 * `getSpin` : rotation propre de l'astre (radians), pour que les nuages tournent avec lui.
 * `group.userData.track(cameraPosition)` est à appeler à chaque image (voir plus bas).
 */
// Déclare et exporte createAtmosphere : l'identifiant, le rayon, les variables uniformes partagées, la rotation propre et l'option d'allègement.
export function createAtmosphere(id, radius, uniforms, getSpin = null) {
  // La description de l'atmosphère de l'astre.
  const spec = ATMOSPHERES[id];
  // Ses paramètres de diffusion.
  const p = scatterParams(id);
  // L'un des deux manque : null.
  if (!spec || !p) return null;
  // Qualité des shaders, la même sur tous les appareils.
  const q = QUALITY;
  // Constantes des shaders de nuages : le nombre d'octaves et la somme de leurs amplitudes.
  const cloudNoise = { octaves: q.octaves, norm: Number(fbmNorm(q.octaves).toFixed(5)) };
  // Groupe de l'atmosphère.
  const group = new THREE.Group();

  // Couches de nuages qui tournent avec l'astre.
  const cloudLayers = []; // tournent avec l'astre
  // Rayon de la couche de nuages opaque, s'il y en a une.
  const cloudFactor = cloudRadiusFactor(id);
  // Avec une couche opaque (début).
  if (cloudFactor) {
    // Sphère des nuages (début).
    const clouds = new THREE.Mesh(
      // Géométrie : une sphère au rayon des nuages.
      new THREE.SphereGeometry(radius * cloudFactor, 96, 72),
      // Matériau à nœuds : la direction du Soleil et l'ombre, partagées ; l'effacement au zoom (1 : opaques) ; les
      // nuages de Vénus, les deux faces dessinées.
      ((u) => nodeMaterial(u, venusCloudNodes(sharedUniforms(u), cloudNoise), { side: THREE.DoubleSide }))({ sunV: uniforms.sunV, shade: uniforms.shade, fade: { value: 1 } }),
    // Fin de la sphère.
    );
    // L'ajoute au groupe.
    group.add(clouds);
    // L'ajoute aux couches qui tournent.
    cloudLayers.push(clouds);
  // Fin du cas avec couche opaque.
  }

  // Nuages simulés : aucun pour l'instant.
  let simClouds = null;
  // Si l'astre en a et qu'ils ne sont pas dessinés par le globe CesiumJS (Terre : voir astre-solide.terre.js) (début).
  if (spec.simClouds && !spec.simClouds.cesium) {
    // Sphère des nuages simulés (début).
    simClouds = new THREE.Mesh(
      // Géométrie : une sphère à l'altitude des nuages.
      new THREE.SphereGeometry(radius * (1 + spec.simClouds.altitudeKm / spec.radiusKm), 96, 72),
      // Matériau à nœuds (début) : ses variables (début).
      ((u) => nodeMaterial(u, earthCloudNodes(sharedUniforms(u), u.windMap.value, cloudNoise), {
        // Transparent, sans écriture de la profondeur, face avant seulement.
        transparent: true, depthWrite: false, side: THREE.FrontSide,
      }))({
        // Le Soleil et l'ombre partagés, le fondu à 1 et l'opacité de la description.
        sunV: uniforms.sunV, shade: uniforms.shade, fade: { value: 1 }, opacity: { value: spec.simClouds.opacity },
        // Vue de la pollution lumineuse (toute la Terre de nuit), partagée avec les tuiles : nuages éteints.
        lightView: uniforms.lightView || { value: 0 },
        // La carte du vent du modèle, l'état de l'animation et son interrupteur à 1.
        windMap: { value: windTexture(null) }, flow: { value: new THREE.Vector3(0, 0, 0) }, flowOn: { value: 1 },
      // Fin des variables et du matériau.
      }),
    // Fin de la sphère.
    );
    // Ordre de dessin : 1.
    simClouds.renderOrder = 1; // après les cartes, avant la coquille de diffusion
    // L'ajoute au groupe.
    group.add(simClouds);
    // L'ajoute aux couches qui tournent.
    cloudLayers.push(simClouds);
  // Fin du cas des nuages simulés.
  }

  // Rayon de la coquille : le sommet de l'atmosphère.
  const shellRadius = radius * p.top;
  // Variables de la coquille (début).
  const shellUniforms = {
    // La direction du Soleil, partagée, et le rayon de l'astre.
    sunV: uniforms.sunV, planetR: { value: radius },
    // Vue de la pollution lumineuse (toute la Terre de nuit), partagée avec les tuiles : pas de lumière du jour diffusée.
    lightView: uniforms.lightView || { value: 0 },
    // Les coefficients et la hauteur d'échelle de Rayleigh.
    betaR: { value: new THREE.Vector3(...p.betaR) }, hR: { value: p.hR },
    // Les coefficients de Mie et d'extinction.
    betaM: { value: new THREE.Vector3(...p.betaM) }, betaE: { value: new THREE.Vector3(...p.betaE) },
    // La hauteur d'échelle et l'asymétrie de Mie.
    hM: { value: p.hM }, gM: { value: p.g },
    // Le niveau de référence et le sommet de l'atmosphère.
    rGround: { value: p.ground }, rTop: { value: p.top },
    // L'intensité du Soleil et la part du voile devant le sol : entière en perspective aérienne.
    sunI: { value: SUN_INTENSITY }, discGain: { value: spec.aerial ? AERIAL_DISC_GAIN : DISC_GAIN },
    // Perspective aérienne : le fond est atténué par l'air traversé.
    aerial: { value: spec.aerial ? 1 : 0 },
    // Dessin sur la couche au-dessus du globe CesiumJS (voir group.userData.overlayMode) : non par défaut.
    overlay: { value: 0 },
    // Translucidité au zoom (Vénus, atmosphereZoomFade) : 1 = atmosphère entière.
    fade: { value: 1 },
  // Fin des variables.
  };
  // Matériau de la coquille : nœuds de la diffusion (nombre de pas selon la qualité) (début).
  const material = nodeMaterial(shellUniforms, shellNodes(sharedUniforms(shellUniforms), q), {
    // Transparent, sans écriture de la profondeur, face avant. Mélange : perspective aérienne, lumière diffusée plus le
    // fond multiplié par la part qui traverse l'air (opacité du fragment) ; sinon additif.
    transparent: true, depthWrite: false, side: THREE.FrontSide,
    // Mélange choisi : additif, ou personnalisé en perspective aérienne.
    ...(spec.aerial ? { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor } : { blending: THREE.AdditiveBlending }),
  // Fin du matériau.
  });
  // La coquille : une sphère au rayon du sommet.
  const shell = new THREE.Mesh(new THREE.SphereGeometry(shellRadius, 96, 72), material);
  // Ordre de dessin : 2.
  shell.renderOrder = 2; // après les cartes et les nuages de l'astre
  // L'ajoute au groupe.
  group.add(shell);

  // De dehors, on dessine la face avant de la coquille (les astres placés devant la masquent normalement). Quand la
  // caméra entre dans l'atmosphère, cette face disparaît : on passe à la face arrière, sans test de profondeur,
  // pour que le ciel et le voile restent dessinés par-dessus le sol.
  // La caméra est-elle dans l'atmosphère : non au départ.
  let inside = false;
  // track : à appeler à chaque image avec la position de la caméra (début).
  group.userData.track = (cameraPosition) => {
    // Distance de la caméra au centre de l'astre.
    const dist = group.getWorldPosition(tmp).distanceTo(cameraPosition);
    // Translucidité au zoom (Vénus) : 1 de loin, translucide de près, d'après l'altitude de la caméra en kilomètres.
    const zoomFade = atmosphereZoomFade(id, (dist / radius - 1) * spec.radiusKm);
    // La coquille n'est visible qu'en dessous de la distance maximale, et tant qu'elle n'est pas totalement effacée.
    shell.visible = dist < radius * MAX_VIEW_RADII && zoomFade > 0.001;
    // Son effacement transmis au shader.
    material.userData.uniforms.fade.value = zoomFade;
    // Couche de nuages opaque (Vénus) : translucide au zoom, laisse voir le fond de carte ; transparente dès qu'elle n'est plus entière.
    if (cloudLayers[0] && cloudFactor) {
      const clouds = cloudLayers[0];
      clouds.material.userData.uniforms.fade.value = zoomFade;
      clouds.visible = zoomFade > 0.001;
      const see = zoomFade < 0.999;
      if (clouds.material.transparent !== see) { clouds.material.transparent = see; clouds.material.depthWrite = !see; clouds.material.needsUpdate = true; }
    }
    // Temps en secondes.
    const seconds = performance.now() / 1000;
    // Vénus : la haute atmosphère fait le tour de la planète en quelques jours, dans le sens de sa rotation
    // (rétrograde), en accéléré.
    // Dérive de la super-rotation : un tour en sens rétrograde par période, accélérée ; nulle sans super-rotation.
    const drift = spec.superRotationDays ? -(seconds * SUPER_ROTATION_ACCELERATION / (spec.superRotationDays * 86400)) * 2 * Math.PI : 0;
    // Avec une rotation propre ou une dérive : toutes les couches de nuages prennent leur somme.
    if (getSpin || drift) { const spin = (getSpin ? getSpin() : 0) + drift; for (const layer of cloudLayers) layer.rotation.y = spin; }
    // Avec des nuages simulés (début).
    if (simClouds) {
      // État de l'animation du vent.
      const f = flowState(seconds);
      // Le transmet au shader.
      simClouds.material.userData.uniforms.flow.value.set(f.s0, f.s1, f.weight1);
      // Fondu selon l'altitude de la caméra en kilomètres.
      const fade = simCloudFade(id, (dist / radius - 1) * spec.radiusKm);
      // Le transmet au shader.
      simClouds.material.userData.uniforms.fade.value = fade;
      // Les nuages ne sont dessinés que si le fondu n'est pas nul.
      simClouds.visible = fade > 0;
    // Fin de ce cas.
    }
    // La caméra est-elle maintenant sous le sommet de l'atmosphère, à 0,2 % près.
    const now = dist < shellRadius * 1.002;
    // Pas de changement : terminé.
    if (now === inside) return;
    // Mémorise le nouvel état.
    inside = now;
    // Dedans : face arrière ; dehors : face avant.
    material.side = inside ? THREE.BackSide : THREE.FrontSide;
    // Dedans : sans test de profondeur.
    material.depthTest = !inside;
    // Signale à three.js que le matériau a changé.
    material.needsUpdate = true;
  // Fin de track.
  };
  /**
   * Mode « couche au-dessus du globe CesiumJS » (engine.renderAtmosphereOverlay) : la couche est un canevas
   * transparent que le navigateur compose en alpha prémultiplié (couleur + fond × (1 − alpha)). Le mélange de la
   * scène three.js (fond × part transmise, ou additif) y donnait une opacité égale à la part transmise : le sol du
   * globe était effacé là où l'air traversé est le plus mince, c'est-à-dire juste sous la caméra (ombre qui suivait la
   * caméra). En mode couche : opacité 1 − part transmise (ou 0 en additif) et mélange prémultiplié.
   */
  // overlayMode : allumé ou éteint (début).
  group.userData.overlayMode = (on) => {
    // Le shader sort l'opacité de la couche.
    material.userData.uniforms.overlay.value = on ? 1 : 0;
    // Couche : mélange prémultiplié (couleur + destination × (1 − alpha), même règle pour l'alpha).
    if (on) Object.assign(material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    // Scène three.js : mélange d'origine (perspective aérienne ou additif).
    else if (spec.aerial) Object.assign(material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: null, blendDstAlpha: null });
    // Additif.
    else Object.assign(material, { blending: THREE.AdditiveBlending, blendSrcAlpha: null, blendDstAlpha: null });
  // Fin de overlayMode.
  };
  // Renvoie le groupe.
  return group;
// Fin de createAtmosphere.
}
