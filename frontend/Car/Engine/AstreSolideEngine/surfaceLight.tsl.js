/**
 * Modèle d'éclairage général des astres en TSL (migration WebGPU) : mêmes formules que GENERIC_LIGHT_GLSL de
 * surfaceLight.jsx, écrites en nœuds TSL pour les matériaux de WebGPURenderer (qui fonctionnent aussi en WebGL 2).
 * Les versions GLSL restent tant que le shader des tuiles n'est pas converti, puis disparaissent.
 * Lot 2 : modèle de la Terre (masse d'air, transmission, lumière du ciel, crépuscule), pour les nuages de la Terre.
 */

// Importe les nœuds TSL utilisés.
import { Fn, acos, clamp as clampT, degrees, exp as expT, float as floatT, min, mix, pow as powT, smoothstep, vec3 as vec3T } from 'three/tsl';
// Importe les constantes physiques de la Terre (épaisseur optique, lumière du ciel), calculées en JavaScript.
import { EARTH_TAU, SKY_LIGHT } from './surfaceLight.jsx';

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

// ---------------------------------------------------------------------------------------------------------------
// Modèle de la Terre (lot 2 de la migration WebGPU) : mêmes formules que EARTH_LIGHT_GLSL de surfaceLight.jsx.
// ---------------------------------------------------------------------------------------------------------------


/** Masse d'air traversée selon d = cos(distance au zénith) (Kasten et Young 1989). GLSL : airMass. */
// Déclare et exporte airMassT (nœud : d).
export const airMassT = /*@__PURE__*/ Fn(([d]) => {
  // Cosinus borné à [0, 1].
  const c = clampT(d, 0, 1);
  // 1 / (c + 0,50572 · (96,07995 − z)^−1,6364), z en degrés.
  return floatT(1).div(c.add(powT(floatT(96.07995).sub(degrees(acos(c))), -1.6364).mul(0.50572)));
// Fin de airMassT.
}).setLayout({ name: 'airMass', type: 'float', inputs: [{ name: 'd', type: 'float' }] });

/** Part de la lumière du Soleil qui traverse l'air (rouge, vert, bleu). GLSL : sunTransmit. */
// Déclare et exporte sunTransmitT (nœud : d).
export const sunTransmitT = /*@__PURE__*/ Fn(([d]) => expT(vec3T(...EARTH_TAU).negate().mul(airMassT(d).sub(1))))
  // Fonction du shader (écrite une seule fois).
  .setLayout({ name: 'sunTransmit', type: 'vec3', inputs: [{ name: 'd', type: 'float' }] });

/** Lumière du ciel, bleutée, qui monte avec le Soleil. GLSL : skyLight. */
// Déclare et exporte skyLightT (nœud : d).
export const skyLightT = /*@__PURE__*/ Fn(([d]) => {
  // Part de 0 à 1.
  const t = clampT(d.add(0.1).div(0.5), 0, 1);
  // Lumière du ciel × t².
  return vec3T(...SKY_LIGHT).mul(t.mul(t));
// Fin de skyLightT.
}).setLayout({ name: 'skyLight', type: 'vec3', inputs: [{ name: 'd', type: 'float' }] });

/** Lueur du crépuscule autour du terminateur. GLSL : twilight. */
// Déclare et exporte twilightT (nœud : d).
export const twilightT = /*@__PURE__*/ Fn(([d]) => vec3T(0.004, 0.018, 0.05).mul(expT(d.mul(d).negate().div(0.012))))
  // Fonction du shader.
  .setLayout({ name: 'twilight', type: 'vec3', inputs: [{ name: 'd', type: 'float' }] });
