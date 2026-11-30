// Importe test, le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict, pour les vérifications.
import assert from 'node:assert/strict';
// Importe le modèle d'éclairage testé.
import { EARTH_TAU, SKY_LIGHT, airMass, glintRoughness, sunTransmit } from './surfaceLight.jsx';
// Importe le modèle de la Terre en TSL (nuages de la Terre, migration WebGPU).
import { airMassT, dayWeight, earthGradeT, earthIrradianceT, jupiterGradeT, jupiterLightT, litColor, oceanGlintT, skyLightT, sunTransmitT, twilightT } from './surfaceLight.tsl.js';

// Test : masse d'air.
test('masse d’air : 1 au zénith, ≈ 2 à 60°, ≈ 38 à l’horizon, croissante', () => {
  // Zénith.
  assert.ok(Math.abs(airMass(1) - 1) < 1e-3);
  // 60° du zénith (cosinus 0,5) : environ 2.
  assert.ok(Math.abs(airMass(0.5) - 2) < 0.01);
  // Horizon : environ 38.
  assert.ok(Math.abs(airMass(0) - 38) < 0.5);
  // Plus le Soleil est bas, plus l'air traversé est épais.
  assert.ok(airMass(0.1) > airMass(0.3) && airMass(0.3) > airMass(0.8));
// Fin du test.
});

// Test : transmission.
test('lumière du Soleil : entière au zénith, rougie et assombrie près de l’horizon', () => {
  // Au zénith : 1 pour chaque couleur.
  for (const c of sunTransmit(1)) assert.ok(Math.abs(c - 1) < 1e-3);
  // Soleil à 3° de hauteur : le rouge passe mieux que le vert, qui passe mieux que le bleu.
  const [r, g, b] = sunTransmit(Math.sin((3 * Math.PI) / 180));
  // Ordre des couleurs, et bleu presque éteint.
  assert.ok(r > g && g > b && b < 0.1);
  // Épaisseur optique et lumière du ciel : bleutées.
  assert.ok(EARTH_TAU[2] > EARTH_TAU[0] && SKY_LIGHT[2] > SKY_LIGHT[0]);
// Fin du test.
});

// Test : reflet.
test('reflet sur la mer : rugosité de Cox et Munk pour un vent de 7 m/s', () => {
  // √(0,003 + 0,00512 × 7) ≈ 0,197.
  assert.ok(Math.abs(glintRoughness() - 0.197) < 1e-3);
  // Mer calme : plus lisse.
  assert.ok(glintRoughness(1) < glintRoughness(7));
// Fin du test.
});

// Test : modèles d'éclairage en TSL (migration WebGPU), utilisés par les tuiles, la sphère de fond et les nuages.
test('modèles d’éclairage : général, Terre et Jupiter en fonctions de shader TSL', () => {
  // Chaque fonction existe (les formules sont celles de l'ancien GLSL ; les matériaux sont testés à part).
  for (const fn of [dayWeight, litColor, airMassT, sunTransmitT, skyLightT, twilightT, earthIrradianceT, oceanGlintT, earthGradeT, jupiterGradeT, jupiterLightT]) assert.equal(typeof fn, 'function');
// Fin du test.
});
