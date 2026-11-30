/**
 * Modèle d'éclairage général des astres en TSL (migration WebGPU) : mêmes formules que GENERIC_LIGHT_GLSL de
 * surfaceLight.jsx, écrites en nœuds TSL pour les matériaux de WebGPURenderer (qui fonctionnent aussi en WebGL 2).
 * GENERIC_LIGHT_GLSL reste tant que les shaders des tuiles ne sont pas convertis (lot suivant), puis disparaît.
 */

// Importe les nœuds TSL utilisés.
import { Fn, min, mix, smoothstep } from 'three/tsl';

/**
 * Part de jour d'un point selon d = cos(angle au Soleil) : terminateur doux avec atmosphère, net sans atmosphère.
 * GLSL : mix(smoothstep(-.12,.22,d),smoothstep(-.02,.04,d),airless).
 */
// Déclare et exporte dayWeight (nœuds : d, airless).
export const dayWeight = /*@__PURE__*/ Fn(([d, airless]) => mix(smoothstep(-0.12, 0.22, d), smoothstep(-0.02, 0.04, d), airless));

/**
 * Couleur éclairée : diffusion simple avec atmosphère, Lommel-Seeliger sans atmosphère (régolithe).
 * GLSL : mix(col*(.38+.72*m0),col*min(1.4,.04+2.*m0/(m0+mu+.001)),airless).
 */
// Déclare et exporte litColor (nœuds : col, m0, mu, airless).
export const litColor = /*@__PURE__*/ Fn(([col, m0, mu, airless]) => mix(
  // Avec atmosphère.
  col.mul(m0.mul(0.72).add(0.38)),
  // Sans atmosphère.
  col.mul(min(1.4, m0.mul(2).div(m0.add(mu).add(0.001)).add(0.04))),
  // Selon l'astre.
  airless,
// Fin de litColor.
));
