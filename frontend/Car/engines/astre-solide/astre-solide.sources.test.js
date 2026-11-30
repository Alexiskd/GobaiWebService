// Tests des sources d'imagerie du globe CesiumJS (node --test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CESIUM_IMAGERY, imageryCredits, layersAt } from './astre-solide.sources.js';

test('trois couches ouvertes, sans clé, de la plus large à la plus fine', () => {
  assert.deepEqual(CESIUM_IMAGERY.map((l) => l.id), ['gibs', 'sentinel2', 'ign']);
  for (const l of CESIUM_IMAGERY) {
    assert.match(l.url, /\{z\}/); assert.match(l.url, /\{x\}/); assert.match(l.url, /\{y\}/);
    assert.doesNotMatch(l.url, /key=|token=|apikey/i);
  }
});

test('mentions sans doublon', () => {
  assert.equal(imageryCredits().split(' · ').length, 3);
});

// Une seule couche par tuile, sauf en France de près (IGN par-dessus Sentinel-2, gardé en secours aux frontières).
test('une couche par zone : GIBS seulement sur l\'Antarctique', () => {
  // Paris de loin : Sentinel-2 seul (avant : GIBS + Sentinel-2).
  assert.deepEqual(layersAt(2.35, 48.85, 5), ['sentinel2']);
  // Paris de près : Sentinel-2 + IGN (avant : GIBS + Sentinel-2 + IGN).
  assert.deepEqual(layersAt(2.35, 48.85, 12), ['sentinel2', 'ign']);
  // Tokyo, de loin et de près : Sentinel-2 seul.
  assert.deepEqual(layersAt(139.7, 35.7, 3), ['sentinel2']); assert.deepEqual(layersAt(139.7, 35.7, 14), ['sentinel2']);
  // Océan Pacifique : Sentinel-2 seul.
  assert.deepEqual(layersAt(-150, 0, 2), ['sentinel2']);
  // Antarctique : GIBS seul.
  assert.deepEqual(layersAt(0, -80, 4), ['gibs']);
// Fin du test.
});
