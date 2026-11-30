/**
 * Points de taille fixe à l'écran, compatibles WebGPU (migration WebGPU).
 *
 * WebGPU ne dessine les points (THREE.Points) qu'à un pixel, quelle que soit la taille demandée. Ici, chaque point est
 * un sprite instancié : un petit carré face à la caméra, de `size` pixels CSS de côté (comme PointsMaterial avec
 * sizeAttenuation: false), dessiné en un seul appel pour tous les points. Fonctionne à l'identique en repli WebGL 2.
 *
 * Les réglages du matériau restent ceux de PointsMaterial (color, size, map, opacity, alphaTest, blending,
 * depthTest, depthWrite, transparent) et se modifient de la même façon (`points.material.size = …`).
 */

// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe le matériau à nœuds des points de WebGPURenderer.
import { PointsNodeMaterial } from 'three/webgpu';
// Importe la lecture d'un attribut par instance en TSL.
import { instancedBufferAttribute } from 'three/tsl';

/** Attribut par point (une valeur par sprite) : positions (3 nombres) ou couleurs (3 nombres). */
// Déclare et exporte pointAttribute : le tableau et le nombre de valeurs par point.
export const pointAttribute = (array, itemSize = 3) => new THREE.InstancedBufferAttribute(array, itemSize);

/**
 * Crée des points de taille fixe à l'écran.
 * @param {THREE.InstancedBufferAttribute} positions positions des points (pointAttribute), dans le repère du parent
 * @param {object} [options] réglages de PointsMaterial (color, size, map, opacity, alphaTest, blending…)
 * @param {THREE.InstancedBufferAttribute|null} [colors] couleur de chaque point (sinon `options.color`)
 * @returns {THREE.Sprite} l'objet à ajouter à la scène ; `bind(positions, colors)` change d'attributs (tampon agrandi),
 *   `count` règle le nombre de points dessinés
 */
// Déclare et exporte createScreenPoints (début).
export function createScreenPoints(positions, options = {}, colors = null) {
  // Matériau des points : taille en pixels, sans atténuation par la distance.
  const material = new PointsNodeMaterial({ sizeAttenuation: false, ...options });
  // Un sprite, instancié une fois par point.
  const points = new THREE.Sprite(material);
  // Les points ne se cliquent pas (et le clic d'un sprite demande une caméra).
  points.raycast = () => {};
  // bind : pose les attributs des points (début).
  points.bind = (pos, col = null) => {
    // Position de chaque sprite.
    material.positionNode = instancedBufferAttribute(pos);
    // Couleur de chaque sprite, s'il y en a une.
    material.colorNode = col ? instancedBufferAttribute(col) : null;
    // Shader à reconstruire.
    material.needsUpdate = true;
    // Tous les points dessinés par défaut.
    points.count = pos.count;
  // Fin de bind.
  };
  // Attributs de départ.
  points.bind(positions, colors);
  // Les points.
  return points;
// Fin de createScreenPoints.
}
