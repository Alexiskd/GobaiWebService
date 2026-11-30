// Tests des réglages du globe CesiumJS (node --test).

// Importe le lanceur de tests de Node.
import test from 'node:test';
// Importe les assertions strictes.
import assert from 'node:assert/strict';
// Importe le réglage de l'anticrénelage.
import { cesiumFxaa, globeFrameRate } from './astre-solide.viewer.js';

// FXAA gardé sur ordinateur, coupé sur écran tactile.
test('FXAA : ordinateur oui, téléphone non', () => {
  // Ordinateur (souris).
  assert.equal(cesiumFxaa(false), true);
  // Téléphone ou tablette (doigt).
  assert.equal(cesiumFxaa(true), false);
// Fin du test.
});

// Cadence du globe de près : celle de l'app sur téléphone, sans limite sur ordinateur.
test('cadence du globe : téléphone 30 / 24 / économie, ordinateur sans limite', () => {
  // Ordinateur : pas de limite.
  assert.equal(globeFrameRate(false, 1000 / 64), undefined);
  // Téléphone haut et milieu de gamme : 30 images par seconde.
  assert.equal(globeFrameRate(true, 1000 / 30), 30);
  // Téléphone modeste : 24.
  assert.equal(globeFrameRate(true, 1000 / 24), 24);
  // Économie d'énergie (une image toutes les 50 ms) : 20.
  assert.equal(globeFrameRate(true, 50), 20);
  // Durée inconnue : pas de limite.
  assert.equal(globeFrameRate(true, 0), undefined);
// Fin du test.
});
