// Tests de la Terre sur le globe CesiumJS : ombre, luminosité des lumières de la nuit, shader des nuages (node --test).

// Importe le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict.
import assert from 'node:assert/strict';
// Importe ce qui est testé.
import { NIGHT_FLOOR, cloudOctaves, cloudShaderSource, earthShade } from './astre-solide.terre.js';

// Ombre : plancher de nuit et compensation des lumières.
test('ombre de la Terre : face de nuit sombre en ombre pleine, éclairée sans ombre ; lumières compensées', () => {
  // Ombre pleine : plancher de nuit, lumières multipliées d'autant.
  const full = earthShade(1);
  assert.equal(full.vertexShadowDarkness, NIGHT_FLOOR); assert.ok(Math.abs(full.lightsBrightness * NIGHT_FLOOR - 1) < 1e-12);
  // Sans ombre : globe entièrement éclairé.
  assert.equal(earthShade(0).vertexShadowDarkness, 1); assert.equal(earthShade(0).lightsBrightness, 1);
  // Valeur illisible : ombre pleine ; hors bornes : bornée.
  assert.equal(earthShade(NaN).vertexShadowDarkness, NIGHT_FLOOR); assert.equal(earthShade(3).vertexShadowDarkness, NIGHT_FLOOR);
  // Plus d'ombre, nuit plus sombre.
  assert.ok(earthShade(0.8).vertexShadowDarkness < earthShade(0.3).vertexShadowDarkness);
// Fin du test.
});

// Shader des nuages : octaves, fonctions et uniforms attendus par le matériau.
test('nuages : shader Fabric complet, moins d’octaves sur écran tactile', () => {
  // Téléphone : 4 octaves ; ordinateur : 5.
  assert.equal(cloudOctaves(true), 4); assert.equal(cloudOctaves(false), 5);
  // Source du shader.
  const src = cloudShaderSource(4);
  // Octaves et somme des amplitudes (1 − 0,5⁴).
  assert.match(src, /const int CLOUD_OCTAVES = 4;/); assert.match(src, /const float CLOUD_NORM = 0\.93750;/);
  // Aucune directive de préprocesseur (refusée au milieu du shader de CesiumJS).
  assert.doesNotMatch(src, /#/);
  // Fonction du matériau, couverture et uniforms.
  assert.match(src, /czm_material czm_getMaterial\(czm_materialInput materialInput\)/);
  assert.match(src, /earthClouds\(p\)/); assert.match(src, /nuageOpacite/); assert.match(src, /nuageOmbre/);
  // Aucun smoothstep aux bornes inversées (non défini en Metal et en WGSL).
  for (const [, a, b] of src.matchAll(/smoothstep\(([-\d.]+),([-\d.]+),/g)) assert.ok(Number(a) < Number(b));
// Fin du test.
});
