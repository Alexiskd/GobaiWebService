// Tests des mesures du globe CesiumJS et du chargeur du relief (node --test).

// Importe le lanceur de tests de Node.
import test from 'node:test';
// Importe les assertions strictes.
import assert from 'node:assert/strict';
// Importe les mesures du globe et leur relevé vide.
import { EMPTY_GLOBE, GlobeMetrics } from './astre-solide.metrics.js';
// Importe la fabrique du chargeur du relief.
import { createTerrainLoader } from './astre-solide.terrain-loader.js';
// Importe la construction du relevé de render-quality.
import { buildMetrics, EMPTY_METRICS } from '../render-quality/metrics/metricsSnapshot.js';

// 30 images de 10 ms en une seconde : 30 images par seconde, 10 ms.
test('GlobeMetrics : images par seconde, temps moyen et plus lent', () => {
  // Fenêtre ouverte à 0.
  const m = new GlobeMetrics(0);
  // 29 images de 10 ms, une de 25 ms.
  for (let i = 0; i < 29; i += 1) m.onRender(10);
  // L'image lente.
  m.onRender(25);
  // File de 12 tuiles.
  m.onQueue(12);
  // Relevé à une seconde.
  const s = m.snapshot(1000, { shown: true, active: true }, { offThread: 40, mainThread: 2, failed: 1 });
  // 30 images par seconde.
  assert.equal(s.rendersPerSec, 30);
  // Temps moyen : (29 × 10 + 25) ÷ 30 = 10,5 ms.
  assert.equal(s.renderMs, 10.5);
  // Image la plus lente.
  assert.equal(s.worstRenderMs, 25);
  // File et compteurs du relief.
  assert.equal(s.tilesLoading, 12); assert.equal(s.reliefOffThread, 40); assert.equal(s.reliefMainThread, 2); assert.equal(s.reliefFailed, 1);
  // Relevé figé.
  assert.ok(Object.isFrozen(s));
// Fin du test.
});

// Après un relevé, la fenêtre repart de zéro.
test('GlobeMetrics : fenêtre remise à zéro après chaque relevé', () => {
  // Fenêtre ouverte à 0.
  const m = new GlobeMetrics(0);
  // Une image.
  m.onRender(8);
  // Premier relevé.
  m.snapshot(500);
  // Second relevé sans image.
  const s = m.snapshot(1000);
  // Aucune image dans la seconde fenêtre.
  assert.equal(s.rendersPerSec, 0); assert.equal(s.renderMs, 0); assert.equal(s.worstRenderMs, 0);
// Fin du test.
});

// Le relevé a les mêmes champs que le relevé vide.
test('GlobeMetrics : mêmes champs que EMPTY_GLOBE', () => {
  // Champs comparés.
  assert.deepEqual(Object.keys(new GlobeMetrics(0).snapshot(1)).sort(), Object.keys(EMPTY_GLOBE).sort());
// Fin du test.
});

// render-quality publie la mesure du globe.
test('buildMetrics : champ globe (null sans globe)', () => {
  // Sans globe.
  assert.equal(EMPTY_METRICS.globe, null); assert.equal(buildMetrics(0, null, null).globe, null);
  // Avec un globe.
  const g = new GlobeMetrics(0).snapshot(1000);
  // Repris tel quel.
  assert.equal(buildMetrics(0, null, null, null, g).globe, g);
// Fin du test.
});

// Faux Worker : répond aux demandes avec des pixels, ou une erreur pour les adresses « bad ».
class FakeWorker {
  // postMessage : réponse asynchrone (début).
  postMessage({ id, url }) {
    // Réponse au tour suivant.
    queueMicrotask(() => this.onmessage({ data: url.includes('bad') ? { id, error: 'HTTP 404' } : { id, rgba: new Uint8ClampedArray(4), size: 1 } }));
  // Fin de postMessage.
  }
  // Arrêt : rien.
  terminate() {}
// Fin de FakeWorker.
}

// Avec un Worker : les tuiles passent par lui, pas par le fil principal.
test('chargeur du relief : lecture dans le Worker', async () => {
  // Fil principal espionné.
  let main = 0;
  // Chargeur avec le faux Worker.
  const loader = createTerrainLoader({ makeWorker: () => new FakeWorker(), fallback: async () => { main += 1; return { rgba: new Uint8ClampedArray(4), size: 1 }; } });
  // Une tuile.
  const px = await loader.load('https://x/1/0/0.png');
  // Pixels reçus du Worker.
  assert.equal(px.size, 1);
  // Erreur rejetée.
  await assert.rejects(loader.load('https://x/bad.png'));
  // Compteurs : un dans le Worker, un en échec, rien sur le fil principal.
  const s = loader.stats();
  // Vérifications.
  assert.equal(s.offThread, 1); assert.equal(s.failed, 1); assert.equal(s.mainThread, 0); assert.equal(main, 0); assert.equal(s.pending, 0);
// Fin du test.
});

// Sans Worker (ancien navigateur) : secours sur le fil principal.
test('chargeur du relief : secours sur le fil principal sans Worker', async () => {
  // Chargeur sans Worker.
  const loader = createTerrainLoader({ makeWorker: () => null, fallback: async () => ({ rgba: new Uint8ClampedArray(4), size: 1 }) });
  // Une tuile.
  await loader.load('https://x/1/0/0.png');
  // Comptée sur le fil principal.
  assert.equal(loader.stats().mainThread, 1); assert.equal(loader.stats().offThread, 0);
// Fin du test.
});

// Panne du Worker : les demandes en attente repassent par le fil principal.
test('chargeur du relief : panne du Worker, demandes relancées', async () => {
  // Worker qui ne répond jamais, puis tombe en panne.
  let w;
  // Chargeur.
  const loader = createTerrainLoader({ makeWorker: () => (w = { postMessage() {}, terminate() {} }), fallback: async () => ({ rgba: new Uint8ClampedArray(4), size: 1 }) });
  // Demande en attente.
  const p = loader.load('https://x/1/0/0.png');
  // Panne.
  w.onerror();
  // Résolue par le fil principal.
  assert.equal((await p).size, 1);
  // Comptée sur le fil principal ; la suivante aussi (Worker abandonné).
  await loader.load('https://x/1/0/1.png');
  // Vérification.
  assert.equal(loader.stats().mainThread, 2);
// Fin du test.
});
