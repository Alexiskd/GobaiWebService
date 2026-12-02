/**
 * Terre sur le globe CesiumJS : ombre jour/nuit, lumières de la nuit (pollution lumineuse) et nuages, dessinés
 * directement par CesiumJS. Seule l'atmosphère (diffusion) reste dans la scène three.js.
 *
 *  - Ombre : éclairage du globe par le Soleil de l'app (scene.light), terminateur en dégradé de Lambert, face de nuit
 *    sombre (plancher NIGHT_FLOOR). Réglée par le bouton « Ombre » et le fondu du zoom (voir earthShade).
 *  - Lumières de la nuit : calque d'imagerie de l'atlas 2025 de David Lorenz (tuiles Web Mercator de 1 024 px),
 *    recolorées en couleurs naturelles, visibles seulement sur la face de nuit (dayAlpha 0, nightAlpha 1).
 *  - Nuages : coque ellipsoïdale à 8 km d'altitude, motif simulé calculé sur la sphère (même bruit que les anciens
 *    nuages three.js), éclairée par le même Soleil, effacée près du sol.
 */

// Importe la source des lumières de la nuit (adresse des tuiles, niveaux, mention) et la recoloration naturelle.
import { EARTH_NIGHT_LIGHTS, naturalLightsImage } from '../../Engine/AstreSolideEngine/MapEngine/earth/nightLights.jsx';
// Importe les réglages des nuages simulés de la Terre (altitude, opacité) et leur fondu selon l'altitude de la caméra.
import { ATMOSPHERES, simCloudFade } from '../../Engine/AstreSolideEngine/AtmosphereEngine/atmosphereData.jsx';

/** Plancher de lumière de la face de nuit (0 = noir) quand l'ombre est pleine. */
// Déclare et exporte le plancher.
export const NIGHT_FLOOR = 0.06;

/**
 * Réglages du globe pour l'ombre de la Terre, d'intensité `v` (0 : pas d'ombre, 1 : ombre pleine) : obscurité de la
 * face de nuit (vertexShadowDarkness, ajoutée à l'éclairage de Lambert) et luminosité du calque des lumières, qui
 * compense cette obscurité pour que les villes gardent leur éclat la nuit.
 */
// Déclare et exporte earthShade : l'intensité (début).
export function earthShade(v) {
  // Intensité bornée entre 0 et 1 (1 si illisible).
  const s = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  // Plancher de la face de nuit : NIGHT_FLOOR en ombre pleine, 1 sans ombre.
  const floor = NIGHT_FLOOR + (1 - NIGHT_FLOOR) * (1 - s);
  // Obscurité et luminosité compensée des lumières.
  return { vertexShadowDarkness: floor, lightsBrightness: 1 / floor };
// Fin de earthShade.
}

/** Gain de l'éclairage de Lambert du globe de la Terre (CesiumJS : 0,9 par défaut). */
// Déclare et exporte le gain.
export const LAMBERT_GAIN = 1.6;

/** Nombre d'octaves du bruit des nuages : moins sur écran tactile (téléphone : moins de calcul). */
// Déclare et exporte cloudOctaves : écran tactile ou non.
export const cloudOctaves = (touch) => (touch ? 4 : 5);

/**
 * Source GLSL (Fabric de CesiumJS) du matériau des nuages : couverture simulée au point de la coque (même motif que
 * les anciens nuages three.js, repère des tuiles : pôles sur Y, −Z = est), blanc éclairé par le Soleil de la scène,
 * face de nuit assombrie selon l'ombre. Uniforms : nuageOpacite (opacité × fondu), nuageOmbre (0 à 1).
 * @param {number} octaves nombre d'octaves du bruit
 */
// Déclare et exporte cloudShaderSource : les octaves (début).
export function cloudShaderSource(octaves = 5) {
  // Somme des amplitudes des octaves (0,5 + 0,25 + …).
  const norm = (1 - 0.5 ** octaves).toFixed(5);
  // Lignes du shader.
  return [
    // Octaves et somme des amplitudes : constantes GLSL, pas de #define (CesiumJS insère la source du matériau au milieu
    // du shader : une directive y fait échouer la compilation, « '#' : invalid character »).
    `const int CLOUD_OCTAVES = ${octaves};`, `const float CLOUD_NORM = ${norm};`,
    // Nombre pseudo-aléatoire entre 0 et 1 à partir d'un point.
    'float cHash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
    // Bruit lissé : interpolation des huit coins de la cellule.
    'float cNoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);',
    'return mix(mix(mix(cHash(i),cHash(i+vec3(1.,0.,0.)),f.x),mix(cHash(i+vec3(0.,1.,0.)),cHash(i+vec3(1.,1.,0.)),f.x),f.y),',
    'mix(mix(cHash(i+vec3(0.,0.,1.)),cHash(i+vec3(1.,0.,1.)),f.x),mix(cHash(i+vec3(0.,1.,1.)),cHash(i+vec3(1.,1.,1.)),f.x),f.y),f.z);}',
    // Somme d'octaves de bruit, ramenée entre 0 et 1.
    'float cFbm(vec3 p){float a=.5,s=0.;for(int i=0;i<CLOUD_OCTAVES;i++){s+=a*cNoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s/CLOUD_NORM;}',
    // Couverture nuageuse : plus de nuages à l'équateur et vers 50°, moins sous les tropiques (x*x : pas de pow négatif).
    'float earthClouds(vec3 p){float lat=asin(clamp(p.y,-1.,1.));float al=abs(lat);float warp=cFbm(p*2.6+1.7);',
    'vec3 q=p*4.6+vec3(warp*2.2,-warp*1.4,warp*1.8);float n=cFbm(q);',
    'float a=lat/.14,b=(al-.92)/.26,c=(al-.45)/.2;float bias=.09*exp(-a*a)+.11*exp(-b*b)-.1*exp(-c*c);',
    'float cover=smoothstep(.5,.74,n+bias);return cover*(.55+.45*cFbm(p*21.+5.));}',
    // Matériau (début).
    'czm_material czm_getMaterial(czm_materialInput materialInput){',
    '  czm_material m=czm_getDefaultMaterial(materialInput);',
    // Normale dans le repère terrestre (ECEF), puis dans le repère des tuiles (Y = pôle Nord, Z = −Y terrestre).
    '  vec3 n=normalize(czm_inverseViewRotation*materialInput.normalEC);vec3 p=vec3(n.x,n.z,-n.y);',
    // Couverture au point.
    '  float cov=earthClouds(p);',
    // Éclairage : dégradé autour du terminateur ; sans ombre, nuages entièrement éclairés.
    '  float d=dot(normalize(materialInput.normalEC),czm_lightDirectionEC);',
    '  float lit=mix(1.,.04+.96*smoothstep(-.12,.25,d),nuageOmbre);',
    // Blanc légèrement bleuté, éclairé ; opacité selon la couverture.
    '  m.diffuse=vec3(.97,.98,1.)*lit;m.alpha=cov*nuageOpacite;',
    '  return m;}',
  // Lignes jointes.
  ].join('\n');
// Fin de cloudShaderSource.
}

/** Ombre, lumières de la nuit et nuages de la Terre sur le globe CesiumJS. */
// Déclare et exporte la classe EarthSky (début).
export class EarthSky {
  /**
   * @param {{ Cesium: object, viewer: object, ellipsoid: object, touch?: boolean }} o la bibliothèque, le globe de la
   *   Terre, son ellipsoïde et l'écran tactile (moins d'octaves de bruit).
   */
  // Constructeur (début).
  constructor({ Cesium, viewer, ellipsoid, touch = false }) {
    // Gardés.
    this.Cesium = Cesium; this.viewer = viewer;
    // Ombre : éclairage de Lambert amplifié, plafonné à 1 (côté jour pleinement éclairé jusqu'à ~55° du point
    // subsolaire, puis dégradé doux jusqu'au terminateur, sans ligne nette).
    viewer.scene.globe.lambertDiffuseMultiplier = LAMBERT_GAIN;
    // Lumières de la nuit (début) : tuiles de l'atlas, recolorées en couleurs naturelles.
    const src = EARTH_NIGHT_LIGHTS;
    // Fournisseur des tuiles Web Mercator de 1 024 px.
    const provider = new Cesium.UrlTemplateImageryProvider({
      url: src.template, tilingScheme: new Cesium.WebMercatorTilingScheme({ ellipsoid }),
      tileWidth: src.tileSize, tileHeight: src.tileSize, maximumLevel: src.maxZoom, credit: new Cesium.Credit(src.attribution),
    });
    // Chargement d'une tuile d'origine.
    const request = provider.requestImage.bind(provider);
    // Chaque tuile recolorée (zones de l'atlas → noir, brun, orange sodium, or, blanc chaud) avant d'être posée.
    provider.requestImage = (x, y, level, req) => {
      // Demande d'origine (undefined si la file des requêtes est pleine : CesiumJS réessaiera).
      const p = request(x, y, level, req);
      // Recolorée à l'arrivée.
      return p && Promise.resolve(p).then((img) => (src.natural ? naturalLightsImage(img) : img));
    };
    // Calque visible seulement la nuit, au-dessus de l'imagerie de jour.
    this.lights = new Cesium.ImageryLayer(provider, { dayAlpha: 0, nightAlpha: 1 });
    // Ajouté en haut de la pile.
    viewer.imageryLayers.add(this.lights);
    // Fin des lumières.
    // Nuages (début) : réglages de la Terre (altitude, opacité).
    this.cloudSpec = ATMOSPHERES.earth?.simClouds || { altitudeKm: 8, opacity: 0.9, fadeNearKm: 600, fadeFarKm: 3000 };
    // Altitude de la coque, en mètres.
    const h = this.cloudSpec.altitudeKm * 1000, r = ellipsoid.radii;
    // Matériau à motif calculé.
    this.cloudMaterial = new Cesium.Material({
      fabric: { type: 'GobaiNuagesTerre', uniforms: { nuageOpacite: 0, nuageOmbre: 1 }, source: cloudShaderSource(cloudOctaves(touch)) },
      translucent: true,
    });
    // La coque (début).
    this.clouds = viewer.scene.primitives.add(new Cesium.Primitive({
      // Ellipsoïde de la Terre agrandi de l'altitude des nuages.
      geometryInstances: new Cesium.GeometryInstance({
        geometry: new Cesium.EllipsoidGeometry({
          radii: new Cesium.Cartesian3(r.x + h, r.y + h, r.z + h), stackPartitions: 96, slicePartitions: 128,
          vertexFormat: Cesium.MaterialAppearance.MaterialSupport.TEXTURED.vertexFormat,
        }),
      }),
      // Couleur du matériau telle quelle (éclairage calculé dans le matériau), transparente, faces avant.
      appearance: new Cesium.MaterialAppearance({
        material: this.cloudMaterial, materialSupport: Cesium.MaterialAppearance.MaterialSupport.TEXTURED,
        flat: true, translucent: true, closed: true, faceForward: false,
      }),
      // Créée tout de suite (pas de worker).
      asynchronous: false,
    // Fin de la coque.
    }));
    // Cachée tant qu'aucun réglage n'est passé.
    this.clouds.show = false;
    // Filet de sécurité : si le dessin du globe échoue (shader refusé par l'appareil), nuages et lumières sont retirés
    // et la boucle de rendu de CesiumJS, arrêtée par l'erreur, est relancée : le globe reste affiché.
    this.offError = viewer.scene.renderError.addEventListener(() => {
      // Déjà fait : rien.
      if (this.failed) return;
      // Noté, puis retirés.
      this.failed = true; this.destroy();
      // Boucle relancée si le globe est affiché.
      if (viewer.container?.style.display !== 'none') viewer.useDefaultRenderLoop = true;
    });
    // Dernier état appliqué.
    this.last = {};
  // Fin du constructeur.
  }

  /**
   * Réglages de l'image : intensité de l'ombre `shade` (0 à 1, fondu du zoom compris), lumières et nuages allumés,
   * altitude de la caméra (km). Demande une image du globe si quelque chose a changé.
   */
  // update (début).
  update({ shade = 1, lightsOn = true, cloudsOn = true, altitudeKm = Infinity }) {
    // Retirés après une erreur de rendu : rien.
    if (this.failed) return;
    // Réglages de l'ombre (l'obscurité de la face de nuit est posée sur le globe par applyShade).
    const s = earthShade(shade);
    // Lumières : seulement avec de l'ombre (sinon pas de nuit) ; luminosité compensée.
    const lightsShow = Boolean(lightsOn) && shade > 0.002;
    // Nuages : opacité × fondu selon l'altitude de la caméra.
    const cloudAlpha = cloudsOn ? this.cloudSpec.opacity * simCloudFade('earth', altitudeKm) : 0;
    // Valeurs arrondies (pas d'image pour un écart imperceptible).
    const key = `${s.vertexShadowDarkness.toFixed(3)}|${lightsShow}|${cloudAlpha.toFixed(3)}|${shade.toFixed(3)}`;
    // Inchangé : rien.
    if (key === this.last.key) return;
    // Noté.
    this.last.key = key;
    // Lumières de la nuit : visibles, luminosité compensée, toujours en haut de la pile d'imagerie.
    this.lights.show = lightsShow; this.lights.brightness = s.lightsBrightness;
    // Remonté en haut s'il a été recouvert.
    const layers = this.viewer.imageryLayers;
    if (layers.indexOf(this.lights) !== layers.length - 1) layers.raiseToTop(this.lights);
    // Nuages : opacité et ombre.
    this.cloudMaterial.uniforms.nuageOpacite = cloudAlpha; this.cloudMaterial.uniforms.nuageOmbre = Math.max(0, Math.min(1, shade));
    // Cachés quand ils sont invisibles.
    this.clouds.show = cloudAlpha > 0.002;
    // Une image.
    this.viewer.scene.requestRender();
  // Fin de update.
  }

  // destroy : retire le calque et la coque (début).
  destroy() {
    // Écoute de l'erreur retirée (hors erreur en cours de traitement).
    if (!this.failed) this.offError?.();
    // Calque des lumières et coque des nuages retirés (une seule fois).
    if (!this.removed && !this.viewer.isDestroyed?.()) { this.removed = true; this.viewer.imageryLayers.remove(this.lights, true); this.viewer.scene.primitives.remove(this.clouds); }
  // Fin de destroy.
  }
// Fin de la classe EarthSky.
}
