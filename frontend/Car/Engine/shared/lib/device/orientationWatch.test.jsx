// Tests du suivi de l'orientation du téléphone (node --test via tsx).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ORIENTATION_INTERVAL_MS, watchOrientation } from './orientationWatch.jsx';

// Fausse fenêtre : garde les écouteurs et permet d'émettre un événement.
const fakeTarget = () => {
  const listeners = new Map();
  return {
    DeviceOrientationEvent: function DeviceOrientationEvent() {}, document: { hidden: false },
    addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: (name) => listeners.delete(name),
    emit: (name, event) => listeners.get(name)?.(event), count: () => listeners.size,
  };
};

test('orientation suivie : cadence limitée, mesures calées sur le nord préférées, arrêt propre', () => {
  const target = fakeTarget(), seen = [];
  let t = 1000;
  const stop = watchOrientation((e) => seen.push(e.alpha), { target, now: () => t });
  assert.equal(target.count(), 2);
  // Première mesure non calée : transmise (rien de mieux pour l'instant).
  target.emit('deviceorientation', { alpha: 10 });
  assert.deepEqual(seen, [10]);
  // Trop tôt : ignorée.
  t += ORIENTATION_INTERVAL_MS - 1; target.emit('deviceorientation', { alpha: 11 });
  assert.deepEqual(seen, [10]);
  // Mesure calée sur le nord : transmise, et les non calées sont ensuite ignorées.
  t += ORIENTATION_INTERVAL_MS; target.emit('deviceorientationabsolute', { alpha: 20, absolute: true });
  t += ORIENTATION_INTERVAL_MS; target.emit('deviceorientation', { alpha: 99 });
  assert.deepEqual(seen, [10, 20]);
  // iPhone : le cap magnétique vaut mesure calée.
  t += ORIENTATION_INTERVAL_MS; target.emit('deviceorientation', { alpha: 30, webkitCompassHeading: 90 });
  assert.deepEqual(seen, [10, 20, 30]);
  // Page cachée : rien.
  target.document.hidden = true;
  t += ORIENTATION_INTERVAL_MS; target.emit('deviceorientationabsolute', { alpha: 40, absolute: true });
  assert.deepEqual(seen, [10, 20, 30]);
  // Arrêt : plus aucun écouteur.
  stop();
  assert.equal(target.count(), 0);
  // Sans capteur : rien n'est posé, l'arrêt ne fait rien.
  const none = { addEventListener: () => { throw new Error('ne doit pas écouter'); } };
  assert.doesNotThrow(() => watchOrientation(() => {}, { target: none })());
});
