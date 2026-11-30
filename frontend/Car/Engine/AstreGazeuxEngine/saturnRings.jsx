// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe le matériau à nœuds de WebGPURenderer (fonctionne aussi en WebGL 2).
import { MeshBasicNodeMaterial } from 'three/webgpu';
// Importe les nœuds TSL utilisés.
import { Discard, Fn, If, abs, clamp, dot, exp, float, length, max, mix, normalize, positionLocal, select, smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl';
// Importe le pont des uniforms partagés (objets { value }) vers TSL.
import { sharedUniforms } from '../shared/lib/three/tslUniforms.js';
// Importe le rayon intérieur, le rayon extérieur, l'épaisseur optique maximale et la construction du profil des anneaux, depuis saturnRingsMath.
import { RING_INNER, RING_OUTER, TAU_MAX, buildRingProfile } from './saturnRingsMath.jsx';

// Anneaux de Saturne : disque plat dont la couleur et la transparence suivent le profil radial réel
// (anneaux D, C, B, division de Cassini, A avec les lacunes d'Encke et de Keeler, F). Voir saturnRingsMath.jsx.
// Tout est calculé dans le repère du disque (plan xy, pôle = z, Saturne au centre) : pas de perte de précision loin du Soleil.

/**
 * Couleur et opacité des anneaux, en TSL (migration WebGPU) : mêmes calculs que l'ancien GLSL. La profondeur
 * logarithmique est gérée par le moteur.
 * @param {object} n nœuds : sunL, camL (repère du disque), radius, inner, outer, tauMax, flatten, shade
 * @param {import('three').Texture} profile profil radial (couleur, opacité)
 */
// ringFragment : le pixel du disque (début).
const ringFragment = (n, profile) => Fn(() => {
  // Point du disque (plan xy).
  const P2 = positionLocal.xy.toVar();
  // Distance au centre en rayons de Saturne, puis position dans le profil (0 au bord intérieur, 1 au bord extérieur).
  const u = length(P2).div(n.radius).sub(n.inner).div(n.outer.sub(n.inner)).toVar();
  // Hors des anneaux : rien.
  If(u.lessThan(0).or(u.greaterThan(1)), () => { Discard(); });
  // Profil à cette distance : couleur et densité.
  const t = texture(profile, vec2(u, 0.5)).toVar();
  // Épaisseur optique.
  const tau = n.tauMax.mul(t.a).mul(t.a).toVar();
  // Point en 3D et direction de la caméra.
  const P = vec3(P2, 0).toVar(), V = normalize(n.camL.sub(P)).toVar();
  // Cosinus de vue et du Soleil par rapport au pôle (faibles près de l'équinoxe de Saturne).
  const mv = max(abs(V.z), 0.03).toVar(), ms = max(abs(n.sunL.z), 0.03).toVar();
  // Opacité.
  const alpha = float(1).sub(exp(tau.negate().div(mv)));
  // Épaisseur traversée par la lumière.
  const x = tau.mul(float(1).div(ms).add(float(1).div(mv))).toVar();
  // Face éclairée : lumière renvoyée par les particules.
  const lit = float(1).sub(exp(x.negate())).mul(ms).div(ms.add(mv)).mul(2.4);
  // Face sombre : lumière qui traverse (C et Cassini ressortent, B s'éteint).
  const through = x.mul(0.5).mul(exp(x.mul(-0.5))).mul(1.9);
  // Face éclairée si le Soleil et la caméra sont du même côté ; sinon face sombre à 60 %, ramené entre 0,22 et 1.
  const b = clamp(select(n.sunL.z.mul(V.z).greaterThan(0), lit, through.mul(0.6)), 0, 1).mul(0.78).add(0.22);
  // Direction du Soleil dans un repère où Saturne aplatie devient une sphère.
  const s = normalize(vec3(n.sunL.xy, n.sunL.z.div(n.flatten))).toVar();
  // Distance, le long de cette direction, du point au plus près du centre (positive : Saturne entre le point et le Soleil).
  const tca = dot(P, s).negate().toVar();
  // Ombre de Saturne progressive entre 0,985 et 1,02 rayon ; aucune du côté du Soleil.
  const shadow = select(tca.greaterThan(0), smoothstep(n.radius.mul(0.985), n.radius.mul(1.02), length(P.add(s.mul(tca)))), float(1));
  // Couleur du profil × éclat et ombre selon le réglage « Ombre » ; opacité.
  return vec4(t.rgb.mul(mix(float(1), b.mul(mix(0.03, 1, shadow)), n.shade)), alpha);
// Fin du pixel.
})();

/**
 * Crée le disque des anneaux pour une Saturne de rayon équatorial `radius` (unités de la scène).
 * `sunPosition()` renvoie la position du Soleil dans la scène ; l'éclairage et l'ombre sont recalés à chaque image.
 */
// Déclare et exporte createSaturnRings : le rayon de Saturne et la fonction qui donne la position du Soleil.
export function createSaturnRings(radius, sunPosition) {
  // Texture du profil radial : 2048 points sur une seule ligne, au format RGBA.
  const profile = new THREE.DataTexture(buildRingProfile(2048), 2048, 1, THREE.RGBAFormat);
  // Filtre d'agrandissement linéaire.
  profile.magFilter = THREE.LinearFilter;
  // Filtre de réduction linéaire avec mipmaps.
  profile.minFilter = THREE.LinearMipmapLinearFilter;
  // Mipmaps générées automatiquement.
  profile.generateMipmaps = true;
  // Signale à three.js que la texture est à envoyer.
  profile.needsUpdate = true;

  // Variables uniformes du shader (début).
  const uniforms = {
    // Le profil.
    profile: { value: profile },
    // Direction du Soleil, provisoire, unitaire.
    sunL: { value: new THREE.Vector3(1, 0, 0.3).normalize() },
    // Position de la caméra, provisoire : à dix rayons au-dessus du disque.
    camL: { value: new THREE.Vector3(0, 0, radius * 10) },
    // Le rayon de Saturne.
    radius: { value: radius },
    // Le rayon intérieur des anneaux.
    inner: { value: RING_INNER },
    // Leur rayon extérieur.
    outer: { value: RING_OUTER },
    // L'épaisseur optique maximale.
    tauMax: { value: TAU_MAX },
    // L'aplatissement : 0,902.
    flatten: { value: 0.902 }, // rayon polaire / rayon équatorial de Saturne
    // Le réglage de l'ombre : 1.
    shade: { value: 1 },       // réglage « Ombre », piloté par le moteur (applyShade)
  // Fin des variables uniformes.
  };
  // Le maillage (début).
  const mesh = new THREE.Mesh(
    // Géométrie : un anneau plat entre les deux rayons, en 256 secteurs.
    new THREE.RingGeometry(radius * RING_INNER, radius * RING_OUTER, 256, 1),
    // Matériau à nœuds : les deux faces dessinées, transparent, sans écriture de la profondeur ; uniforms gardés dans
    // userData (réglage « Ombre » piloté par le moteur, voir setup.jsx).
    Object.assign(new MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }), {
      // Le pixel (variables relues avant chaque rendu).
      fragmentNode: ringFragment(sharedUniforms(uniforms), profile),
      // Les uniforms.
      userData: { uniforms },
    // Fin du matériau.
    })
  // Fin du maillage.
  );
  // Avant chaque rendu du maillage (début).
  mesh.onBeforeRender = (renderer, scene, camera) => {
    // Position de la caméra, ramenée dans le repère du disque.
    mesh.worldToLocal(uniforms.camL.value.setFromMatrixPosition(camera.matrixWorld));
    // Position du Soleil, ramenée dans le repère du disque.
    const sun = mesh.worldToLocal(uniforms.sunL.value.copy(sunPosition()));
    // Rendue unitaire si elle n'est pas nulle.
    if (sun.lengthSq() > 0) sun.normalize();
  // Fin du traitement avant rendu.
  };
  // Fonction de libération rangée dans userData : libère la texture, la géométrie et le matériau.
  mesh.userData.dispose = () => { profile.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); };
  // Renvoie le maillage.
  return mesh;
// Fin de createSaturnRings.
}
