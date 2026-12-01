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

// Importe la pose des couches d'imagerie de la Terre et leurs sources.
import { addEarthImagery } from './astre-solide.viewer.js';
import { CESIUM_IMAGERY } from './astre-solide.sources.js';

test('imagerie de la Terre : toutes les couches sont posées, même si `add` ne renvoie rien (comme dans CesiumJS)', () => {
  // Faux CesiumJS : les mêmes constructeurs, et une collection dont `add` ne renvoie rien.
  const added = [];
  const Cesium = {
    UrlTemplateImageryProvider: function UrlTemplateImageryProvider(o) { Object.assign(this, o); },
    Credit: function Credit(text) { this.text = text; },
    Rectangle: { fromDegrees: (...b) => b },
    ImageryLayer: function ImageryLayer(provider, options) { this.provider = provider; this.options = options; this.alpha = 1; },
  };
  const viewer = { imageryLayers: { add: (layer) => { added.push(layer); } } };
  const layers = addEarthImagery(Cesium, viewer);
  // Une couche par source, dans l'ordre, toutes ajoutées au globe.
  assert.equal(layers.length, CESIUM_IMAGERY.length);
  assert.deepEqual(added, layers);
  assert.deepEqual(layers.map((l) => l.provider.url), CESIUM_IMAGERY.map((s) => s.url));
  // Seules les couches à niveau de terrain minimal (photos IGN) sont notées pour le fondu.
  assert.deepEqual(layers.map((l) => l.fadeFromLevel ?? null), CESIUM_IMAGERY.map((s) => s.minimumTerrainLevel ?? null));
  assert.ok(layers.some((l) => l.fadeFromLevel === 10));
  // Emprise et mention transmises.
  assert.deepEqual(layers[1].provider.rectangle, CESIUM_IMAGERY[1].bbox);
  assert.equal(layers[1].provider.credit.text, CESIUM_IMAGERY[1].credit);
});
