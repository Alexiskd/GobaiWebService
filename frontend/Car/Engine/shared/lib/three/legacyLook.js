/**
 * Rendu identique à three.js 0.128 après la mise à jour de three.js.
 *
 * Depuis la version 0.152, three.js gère les couleurs (ColorManagement, sortie sRGB) et, depuis la 0.155, éclaire en
 * unités physiques (les anciennes intensités sont divisées par π). Toute l'app a été réglée à l'œil sous 0.128 :
 * ce module remet ce comportement, pour que la mise à jour ne change ni les couleurs ni la lumière.
 *
 * Il doit être importé en tout premier par chaque point d'entrée (main.jsx, page d'embarquement) : les couleurs
 * créées avant lui seraient converties.
 */

// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';

// Couleurs prises telles quelles, sans conversion sRGB → linéaire (comme en 0.128).
THREE.ColorManagement.enabled = false;

/**
 * Facteur des intensités de lumière : 0.128 multipliait en interne la lumière ambiante et les lumières ponctuelles
 * par π ; les versions récentes ne le font plus. Chaque intensité réglée pour 0.128 est donc multipliée par π.
 */
// Déclare et exporte le facteur.
export const LEGACY_LIGHT_SCALE = Math.PI;

/**
 * Moteur de rendu réglé comme en 0.128 : sortie linéaire (aucune conversion vers sRGB), sauf `srgb` vrai pour un
 * rendu qui demandait déjà une sortie sRGB (outputEncoding = sRGBEncoding).
 * @param {object} renderer moteur three.js (WebGPURenderer ou WebGLRenderer)
 * @param {{ srgb?: boolean }} [options]
 * @returns {object} le même moteur
 */
// Déclare et exporte legacyRenderer (début).
export function legacyRenderer(renderer, { srgb = false } = {}) {
  // Sortie linéaire (0.128 par défaut) ou sRGB (demandée explicitement).
  renderer.outputColorSpace = srgb ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace;
  // Le moteur.
  return renderer;
// Fin de legacyRenderer.
}

/** Texture dont les couleurs sont en sRGB (ancien `encoding = sRGBEncoding`). */
// Déclare et exporte srgbTexture : la texture.
export const srgbTexture = (texture) => { texture.colorSpace = THREE.SRGBColorSpace; return texture; };
