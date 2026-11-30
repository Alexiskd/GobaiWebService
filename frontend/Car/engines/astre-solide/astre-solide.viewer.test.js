// Tests des réglages du globe CesiumJS (node --test).

// Importe le lanceur de tests de Node.
import test from 'node:test';
// Importe les assertions strictes.
import assert from 'node:assert/strict';
// Importe le réglage de l'anticrénelage.
import { cesiumFxaa } from './astre-solide.viewer.js';

// FXAA gardé sur ordinateur, coupé sur écran tactile.
test('FXAA : ordinateur oui, téléphone non', () => {
  // Ordinateur (souris).
  assert.equal(cesiumFxaa(false), true);
  // Téléphone ou tablette (doigt).
  assert.equal(cesiumFxaa(true), false);
// Fin du test.
});
