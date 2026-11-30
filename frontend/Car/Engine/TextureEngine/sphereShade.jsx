// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe le matériau à nœuds de WebGPURenderer (fonctionne aussi en WebGL 2).
import { MeshBasicNodeMaterial } from 'three/webgpu';
// Importe les nœuds TSL utilisés.
import { Fn, dot, faceDirection, max, mix, modelNormalMatrix, normalLocal, normalize, positionViewDirection, uniform, vec3 } from 'three/tsl';
// Importe le modèle d'éclairage général en TSL, partagé avec les cartes.
import { dayWeight, litColor } from '../AstreSolideEngine/surfaceLight.tsl.js';
// Importe le pont des uniforms partagés (objets { value } des tuiles) vers TSL.
import { sharedUniform } from '../shared/lib/three/tslUniforms.js';

// Sphère de couleur unie avec le même éclairage jour/nuit que les cartes (tiles/tileShaders.jsx) : face tournée vers
// le Soleil éclairée, face opposée dans l'ombre, et le même réglage « Ombre » (uniform `shade`, 0 = astre entièrement
// éclairé, 1 = ombre). Sert aux astres sans carte : géantes gazeuses, satellites en sphère unie, fond des planètes.
// Avant, ces sphères étaient éclairées par les lumières de la scène : elles ne suivaient ni le bouton « Ombre » ni
// l'intensité de l'ombre des cartes.

/**
 * Matériau d'une sphère unie ombrée (astre sans carte, fond d'un astre tuilé) : mêmes calculs que l'ancien
 * ShaderMaterial GLSL, en TSL (migration WebGPU). La profondeur logarithmique est gérée par le moteur.
 * @param color     couleur de l'astre (THREE.Color ou valeur acceptée par THREE.Color)
 * @param uniforms  uniforms partagés de ses cartes (TileManager.uniforms) : `sunV` (direction du Soleil dans le repère
 *                  caméra), `shade` (réglage « Ombre ») et `airless` — relus avant chaque rendu (sharedUniform)
 * @param side      THREE.DoubleSide pour une géante gazeuse (visible aussi de l'intérieur)
 */
// Déclare et exporte createShadedSphereMaterial : la couleur, les uniformes partagés et la face dessinée (début).
export function createShadedSphereMaterial(color, uniforms, side = THREE.FrontSide) {
  // Couleur de l'astre (propre au matériau, gardée dans userData pour qui voudrait la changer).
  const colorU = uniform(new THREE.Color(color));
  // Direction du Soleil (repère caméra), réglage « Ombre » et astre sans atmosphère : partagés avec les cartes.
  const sunV = sharedUniform(uniforms.sunV), shade = sharedUniform(uniforms.shade), airless = sharedUniform(uniforms.airless);
  // Matériau sans éclairage de three.js : la couleur calculée est la couleur affichée.
  const material = new MeshBasicNodeMaterial({ side });
  // Couleur de chaque pixel (début).
  material.colorNode = Fn(() => {
    // Normale (repère caméra), retournée sur la face arrière (comme `if(!gl_FrontFacing)N=-N;`) ; direction vers la caméra.
    const N = normalize(modelNormalMatrix.mul(normalLocal)).mul(faceDirection), V = positionViewDirection;
    // Cosinus de l'angle au Soleil, de l'angle à la caméra et éclairement direct.
    const d = dot(N, sunV).toVar(), mu = max(dot(N, V), 0), m0 = max(d, 0);
    // Part de jour.
    const day = dayWeight(d, airless);
    // Couleur éclairée.
    const lit = litColor(colorU, m0, mu, airless);
    // Face de nuit : presque noire, un peu bleutée avec atmosphère.
    const night = colorU.mul(mix(vec3(0.024, 0.034, 0.06), vec3(0.012, 0.014, 0.017), airless));
    // Sans ombre : la couleur pleine ; avec : nuit → jour.
    return mix(colorU, mix(night, lit, day), shade);
  // Fin de la couleur.
  })();
  // Couleur de l'astre accessible (même rôle que l'ancien uniform `color`).
  material.userData.color = colorU;
  // Le matériau.
  return material;
// Fin de createShadedSphereMaterial.
}
