// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe les matériaux à nœuds de WebGPURenderer (fonctionnent aussi en WebGL 2).
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
// Importe les nœuds TSL utilisés.
import { Discard, Fn, If, Loop, asin, atan, clamp, dot, exp, float, instancedBufferAttribute, length, max, mix, normalize, positionLocal, pow, screenCoordinate, smoothstep, step, uniform, uv, vec3, vec4 } from 'three/tsl';
// Importe le hachage et le bruit de valeur (les mêmes que les nuages).
import { cHash, cNoise } from '../../AstreSolideEngine/AtmosphereEngine/atmosphereClouds.jsx';
// Importe la somme des amplitudes du bruit et la qualité des shaders, depuis powerSaver.
import { QUALITY, fbmNorm } from '../../AstreSolideEngine/PerfEngine/powerSaver.jsx';
// Importe la liste des galaxies, le décodage du catalogue, la base d'une galaxie et le repère galactique, depuis skyMath.
import { DEEP_SKY, decodeStarCatalog, deepSkyBasis, galacticFrame } from './skyMath.jsx';

/** Catalogue d'étoiles (Yale Bright Star Catalogue, ~9 100 étoiles, 71 Ko), voir scripts/build-star-catalog.mjs. */
// Déclare et exporte l'adresse du catalogue d'étoiles.
export const STAR_CATALOG_URL = '/data/stars-bsc5.bin';
// Déclare et exporte la mention de la source des étoiles.
export const SKY_ATTRIBUTION = 'Étoiles : Yale Bright Star Catalogue (BSC5)';

// D : le nombre de radians dans un degré.
const D = Math.PI / 180;
// Constante de temps du lissage de l'intensité : 250 ms.
const FADE_MS = 250; // lissage de l'intensité (éblouissement, jour/nuit)

/**
 * FBM du ciel en TSL (migration WebGPU) : même bruit de valeur que les nuages (cNoise), décalages propres au ciel, et
 * gain qui garde la luminosité de la version à 5 octaves. Une version par nombre d'octaves.
 */
// Fonctions déjà créées, par nombre d'octaves.
const SKY_FBM = new Map();
// skyFbmOf : le FBM du ciel pour `octaves` octaves et le gain `gain` (début).
const skyFbmOf = (octaves, gain) => {
  // Pas encore créé (début).
  if (!SKY_FBM.has(octaves)) SKY_FBM.set(octaves, Fn(([p0]) => {
    // Somme, amplitude et point courant.
    const v = float(0).toVar(), a = float(0.5).toVar(), p = vec3(p0).toVar();
    // Chaque octave (début).
    Loop(octaves, () => {
      // Ajoute le bruit à son amplitude.
      v.addAssign(a.mul(cNoise(p)));
      // Fréquence doublée, décalée.
      p.assign(p.mul(2.03).add(vec3(17.1, 9.2, 3.7)));
      // Amplitude divisée par deux.
      a.mulAssign(0.5);
    // Fin de l'octave.
    });
    // Somme × gain.
    return v.mul(gain);
  // Fin de la fonction.
  }).setLayout({ name: `skyFbm${octaves}`, type: 'float', inputs: [{ name: 'p', type: 'vec3' }] }));
  // La fonction.
  return SKY_FBM.get(octaves);
// Fin de skyFbmOf.
};

/**
 * Pixel de la Voie lactée et des galaxies proches, en TSL (migration WebGPU) : mêmes calculs que l'ancien GLSL. Le
 * ciel est une sphère de rayon 1 rendue dans sa propre scène, sans test de profondeur : l'ancien `gl_Position = p.xyww`
 * (plan lointain) n'est plus nécessaire.
 * @param {object} n nœuds : toGal (mat3), intensity
 * @param {Array<object>} gal galaxies proches : nœuds c, a, b, color, lum
 * @param fbm fonction FBM du ciel
 */
// milkyWayFragment : le pixel (début).
const milkyWayFragment = (n, gal, fbm) => Fn(() => {
  // Direction vue.
  const dir = normalize(positionLocal).toVar();
  // Couleur cumulée.
  const col = vec3(0).toVar();
  // Galaxies proches : Andromède et les Nuages de Magellan (début).
  for (const g of gal) {
    // Près de son centre (début).
    If(dot(dir, g.c).greaterThan(0.95), () => {
      // Coordonnées réduites sur ses deux axes.
      const x = dot(dir, g.a), y = dot(dir, g.b), r2 = x.mul(x).add(y.mul(y)).toVar();
      // Halo et cœur, aspect grumeleux.
      const lum = exp(r2.mul(-2.5)).mul(g.lum.x).add(exp(r2.mul(-30)).mul(g.lum.y)).mul(mix(float(1), fbm(dir.mul(60)).mul(1.1).add(0.45), g.lum.z));
      // Ajoutée.
      col.addAssign(g.color.mul(lum));
    // Fin du centre.
    });
  // Fin des galaxies.
  }
  // Direction dans le repère galactique.
  const g = n.toGal.mul(dir).toVar();
  // Latitude galactique.
  const b = asin(clamp(g.z, -1, 1)).toVar();
  // Cosinus de la longitude et longitude.
  const cl = g.x.div(max(length(g.xy), 1e-4)), l = atan(g.y, g.x).toVar();
  // Proximité du centre galactique.
  const center = cl.mul(0.5).add(0.5).toVar();
  // Épaisseur du disque, plus grande vers le centre.
  const width = mix(0.07, 0.17, center.mul(center).mul(center)).toVar();
  // Disque, bulbe et halo.
  const disk = exp(b.mul(b).negate().div(width.mul(width))).mul(center.mul(center).mul(0.7).add(0.3)).toVar();
  // Bulbe.
  const bulge = exp(l.mul(l).div(0.09).add(b.mul(b).div(0.035)).negate()).toVar();
  // Halo.
  const halo = exp(b.mul(b).negate().div(0.12)).mul(0.1).mul(center.mul(0.6).add(0.4)).toVar();
  // Lumière de base.
  const base = disk.add(bulge.mul(0.9)).add(halo);
  // Assez lumineux pour calculer les détails (début).
  If(base.greaterThan(0.003), () => {
    // Structures étirées le long du plan galactique.
    const gn = vec3(g.x, g.y, g.z.mul(2.6)).toVar();
    // Nuages et détails.
    const clouds = fbm(gn.mul(3.2)).toVar(), detail = fbm(gn.mul(13).add(5.3));
    // Lumière.
    const lum = disk.mul(clouds.mul(clouds).mul(1.9).add(0.2)).mul(detail.mul(0.8).add(0.6)).add(bulge.mul(0.9).mul(clouds.mul(0.6).add(0.7))).add(halo).toVar();
    // Poussières : bandes sombres et rift.
    const lanes = smoothstep(0.45, 0.72, fbm(gn.mul(7).add(11.3))).mul(exp(b.mul(b).negate().div(width.mul(width).mul(0.3)))).mul(center.mul(0.65).add(0.35));
    // Rift.
    const rift = exp(b.sub(0.012).mul(b.sub(0.012)).negate().div(width.mul(width).mul(0.035))).mul(smoothstep(0.25, 0.85, center)).mul(smoothstep(0.3, 0.55, fbm(gn.mul(4).add(3.1))));
    // Absorption.
    const absorb = clamp(lanes.add(rift.mul(0.8)), 0, 1).toVar();
    // Lumière absorbée.
    lum.mulAssign(float(1).sub(absorb.mul(0.85)));
    // Teinte : bleutée au loin, dorée vers le centre, rougie par la poussière.
    const tint = mix(vec3(0.66, 0.73, 1), vec3(1, 0.86, 0.68), clamp(center.mul(center).mul(0.8).add(bulge.mul(0.6)), 0, 1)).mul(mix(vec3(1), vec3(1, 0.78, 0.6), absorb.mul(0.6)));
    // Ajoutée.
    col.addAssign(tint.mul(lum).mul(0.22));
  // Fin des détails.
  });
  // Intensité (éblouissement, jour).
  col.mulAssign(n.intensity);
  // Tramage d'un demi-niveau contre les bandes de dégradé.
  col.addAssign(cHash(vec3(screenCoordinate.xy, 1)).sub(0.5).div(255).mul(step(0.002, col.r.add(col.g).add(col.b))));
  // Le pixel.
  return vec4(col, 1);
// Fin du pixel.
})();

/**
 * Ciel au-delà du Système solaire, rendu avant la scène dans une scène séparée :
 * sa caméra ne copie que l'orientation de la caméra principale, ce qui le rend indépendant de l'origine
 * flottante, du plan proche dynamique et du tampon de profondeur logarithmique.
 *  - étoiles réelles (positions, magnitudes, couleurs) chargées depuis STAR_CATALOG_URL ;
 *  - Voie lactée procédurale orientée selon le vrai repère galactique ;
 *  - Andromède et les Nuages de Magellan à leur position réelle.
 */
// Déclare et exporte la classe SkyLayer (début).
export class SkyLayer {
  // Constructeur : l'adresse du catalogue, la fonction appelée au chargement et l'option d'allègement (début).
  constructor({ url = STAR_CATALOG_URL, onLoad } = {}) {
    // Nombre d'octaves du bruit : détail élevé du fond procédural, conservé sur tous les appareils.
    const octaves = QUALITY.octaves;
    // Scène séparée du ciel.
    this.scene = new THREE.Scene();
    // Caméra du ciel.
    this.cam = new THREE.PerspectiveCamera(45, 1, 0.1, 10);
    // Visible.
    this.visible = true;
    // Intensité actuelle : 1.
    this.intensity = 1;
    // Intensité visée : 1.
    this.intensityGoal = 1;
    // Pas encore libéré.
    this.disposed = false;

    // Repère galactique.
    const gal = galacticFrame();
    // Lignes de la matrice = axes galactiques : uToGal * dir donne les coordonnées galactiques.
    // Matrice dont les lignes sont les trois axes galactiques.
    const toGal = new THREE.Matrix3().set(...gal.x, ...gal.y, ...gal.z);

    // vecs : un champ de chaque galaxie, sous forme de vecteurs.
    const vecs = (key) => DEEP_SKY.map((o) => new THREE.Vector3(...o[key]));
    // Base de chaque galaxie, avec ses deux demi-axes en radians.
    const bases = DEEP_SKY.map((o) => ({ ...deepSkyBasis(o.ra, o.dec, o.pa), a: o.a * D, b: o.b * D }));
    // Sphère de la Voie lactée (début).
    this.milkyWay = new THREE.Mesh(
      // Géométrie : une sphère de rayon 1.
      new THREE.SphereGeometry(1, 192, 96),
      // Matériau à nœuds (début) : face intérieure, sans test ni écriture de la profondeur.
      (() => {
        // Le matériau.
        const material = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false });
        // Intensité, modifiée à chaque image (render).
        this.milkyWayIntensity = uniform(1);
        // Galaxies proches : centre, axes réduits, couleur et éclats (fixés à la création).
        const gal = bases.map((s, i) => ({
          // Centre.
          c: uniform(new THREE.Vector3(...s.center)),
          // Grand axe ÷ demi-grand axe.
          a: uniform(new THREE.Vector3(...s.major).divideScalar(s.a)),
          // Petit axe ÷ demi-petit axe.
          b: uniform(new THREE.Vector3(...s.minor).divideScalar(s.b)),
          // Couleur.
          color: uniform(vecs('color')[i]),
          // Halo, cœur (× 0,16) et aspect grumeleux.
          lum: uniform(new THREE.Vector3(DEEP_SKY[i].glow * 0.16, DEEP_SKY[i].core * 0.16, DEEP_SKY[i].clumpy)),
        // Fin des galaxies.
        }));
        // Le pixel : FBM au nombre d'octaves de l'appareil, gain qui garde la luminosité de la version à 5 octaves.
        material.fragmentNode = milkyWayFragment({ toGal: uniform(toGal), intensity: this.milkyWayIntensity }, gal, skyFbmOf(octaves, Number((fbmNorm(5) / fbmNorm(octaves)).toFixed(5))));
        // Le matériau.
        return material;
      // Fin du matériau.
      })()
    // Fin de la sphère.
    );
    // Ordre de dessin : 0.
    this.milkyWay.renderOrder = 0;
    // L'ajoute à la scène du ciel.
    this.scene.add(this.milkyWay);

    // Intensité des étoiles, modifiée à chaque image (render).
    this.starIntensity = uniform(1);
    // Matériau des étoiles (créé avec leurs attributs, voir setStars) : aucun avant le chargement.
    this.starMaterial = null;
    // Points des étoiles : aucun avant le chargement.
    this.stars = null;

    // Contrôleur d'annulation, s'il existe dans l'environnement.
    this.ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    // Télécharge le catalogue.
    fetch(url, { signal: this.ctrl?.signal })
      // Réponse correcte : ses octets ; sinon une erreur avec le code HTTP.
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
      // Quand les octets sont arrivés (début).
      .then((buf) => {
        // Ciel déjà libéré : rien à faire.
        if (this.disposed) return;
        // Décode le catalogue et pose les étoiles.
        this.setStars(decodeStarCatalog(buf));
        // Appelle la fonction de chargement.
        onLoad?.();
      // Fin du traitement.
      })
      // Erreur ignorée.
      .catch(() => { /* sans catalogue, la Voie lactée reste affichée */ });
  // Fin du constructeur.
  }

  // setStars : reçoit les positions, les magnitudes et les couleurs (début).
  setStars({ positions, mags, colors }) {
    // Attributs par étoile (une instance de sprite par étoile) : position, magnitude, couleur.
    const pos = instancedBufferAttribute(new THREE.InstancedBufferAttribute(positions, 3));
    // Magnitude.
    const mag = instancedBufferAttribute(new THREE.InstancedBufferAttribute(mags, 1));
    // Couleur.
    const color = instancedBufferAttribute(new THREE.InstancedBufferAttribute(colors, 3));
    // Matériau à nœuds des étoiles : sprites (WebGPU ne dessine que des points d'un pixel), additifs, sans profondeur.
    const material = new PointsNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, sizeAttenuation: false });
    // Position de l'étoile.
    material.positionNode = pos;
    // Taille en pixels CSS selon la magnitude (le matériau multiplie par la densité de pixels, comme l'ancien uDpr).
    material.sizeNode = clamp(float(7.4).sub(mag.mul(0.82)), 2.7, 12);
    // Couleur et opacité du pixel (début).
    material.fragmentNode = Fn(() => {
      // Position dans le sprite, de −1 à 1.
      const p = uv().mul(2).sub(1).toVar();
      // Distance au centre, au carré.
      const r2 = dot(p, p).toVar();
      // Hors du disque : rien.
      If(r2.greaterThan(1), () => { Discard(); });
      // Éclat selon la magnitude, multiplié par l'intensité du ciel.
      const alpha = clamp(pow(10, mag.sub(3).mul(-0.4)), 0.3, 1).mul(this.starIntensity);
      // Profil : halo large et cœur serré.
      const a = exp(r2.mul(-3)).mul(0.55).add(exp(r2.mul(-12)).mul(0.9));
      // Couleur de l'étoile.
      return vec4(color, a.mul(alpha));
    // Fin du pixel.
    })();
    // Gardé.
    this.starMaterial = material;
    // Les étoiles : un sprite instancié par étoile.
    this.stars = new THREE.Sprite(material);
    // Nombre d'étoiles.
    this.stars.count = mags.length;
    // Jamais écartées par le test de visibilité.
    this.stars.frustumCulled = false;
    // Ordre de dessin : 1.
    this.stars.renderOrder = 1;
    // Les ajoute à la scène du ciel.
    this.scene.add(this.stars);
  // Fin de setStars.
  }

  // setVisible : garde l'état, converti en booléen.
  setVisible(on) { this.visible = Boolean(on); }

  /** Intensité visée (0..1), atteinte en douceur : éblouissement solaire, ciel de jour. */
  // setTargetIntensity : garde l'intensité visée, bornée entre 0 et 1.
  setTargetIntensity(v) { this.intensityGoal = Math.min(1, Math.max(0, v)); }

  /** Rend le ciel avec l'orientation et le champ de `cam`. À appeler après renderer.clear(), avant la scène. */
  // render : le moteur de rendu, la caméra principale et le temps écoulé, 16 ms par défaut (début).
  render(renderer, cam, dt = 16) {
    // Ciel masqué : rien à faire.
    if (!this.visible) return;
    // Rapproche l'intensité de l'intensité visée, selon le temps écoulé (200 ms au plus).
    this.intensity += (this.intensityGoal - this.intensity) * (1 - Math.exp(-Math.min(dt, 200) / FADE_MS));
    // Intensité négligeable : rien n'est dessiné.
    if (this.intensity < 0.005) return;

    // La caméra du ciel.
    const c = this.cam;
    // Si le champ ou les proportions ont changé (début).
    if (c.fov !== cam.fov || c.aspect !== cam.aspect) {
      // Copie le champ.
      c.fov = cam.fov;
      // Copie les proportions.
      c.aspect = cam.aspect;
      // Recalcule la matrice de projection.
      c.updateProjectionMatrix();
    // Fin de ce cas.
    }
    // Copie l'orientation de la caméra principale.
    c.quaternion.copy(cam.quaternion);
    // Met à jour sa matrice.
    c.updateMatrixWorld();

    // Transmet l'intensité à la Voie lactée.
    this.milkyWayIntensity.value = this.intensity;
    // Transmet l'intensité aux étoiles.
    this.starIntensity.value = this.intensity;
    // Dessine la scène du ciel.
    renderer.render(this.scene, c);
  // Fin de render.
  }

  // dispose : libère le ciel (début).
  dispose() {
    // Note qu'il est libéré.
    this.disposed = true;
    // Annule le téléchargement en cours.
    this.ctrl?.abort();
    // Libère la géométrie de la Voie lactée.
    this.milkyWay.geometry.dispose();
    // Libère son matériau.
    this.milkyWay.material.dispose();
    // Libère le matériau des étoiles (la géométrie du sprite est partagée par three.js).
    this.starMaterial?.dispose();
  // Fin de dispose.
  }
// Fin de la classe SkyLayer.
}
