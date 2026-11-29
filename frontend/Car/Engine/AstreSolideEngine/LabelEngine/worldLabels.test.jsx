// Importe test, le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict, pour les vérifications.
import assert from 'node:assert/strict';
// Importe les noms des villes.
import { WorldLabels } from './worldLabels.jsx';

// Test : les lieux des tuiles rejoignent les villes de l'app, sans doublon, une seule liste.
test('noms des villes : lieux des tuiles ajoutés après les villes de l’app, sans doublon proche', () => {
  // Étiquettes hiérarchisées, sans parent (aucun élément HTML créé ici).
  const labels = new WorldLabels({ parent: null, tiered: true });
  // Villes de l'app : Paris.
  labels.setCities([{ name: 'Paris', lon: 2.35, lat: 48.86, pop: 11e6, capital: true }]);
  // Lieux des tuiles : Paris (déjà nommé, tout près), Paris au Texas (loin), un village et une ville.
  labels.setPlaces([
    { name: 'Villiers', lon: 2.0, lat: 48.9, tier: 3, maxAlt: 0.008, order: 320 },
    { name: 'Paris', lon: 2.35, lat: 48.85, tier: 1, maxAlt: 0.08, order: 100 },
    { name: 'Paris', lon: -95.55, lat: 33.66, tier: 2, maxAlt: 0.08, order: 200 },
    { name: 'Rouen', lon: 1.1, lat: 49.44, tier: 2, maxAlt: 0.08, order: 201 },
  ]);
  // Une seule liste : la ville de l'app, puis les lieux du plus important au moins important.
  assert.deepEqual(labels.items.map((c) => `${c.name}@${Math.round(c.lon)}`), ['Paris@2', 'Paris@-96', 'Rouen@1', 'Villiers@2']);
  // Mêmes champs que les villes : niveau de style, boîte, point sur la sphère, altitude d'apparition gardée.
  const rouen = labels.items[2];
  assert.equal(rouen.tier, 2); assert.ok(rouen.w > 0 && rouen.h > 0); assert.ok(Number.isFinite(rouen.x)); assert.equal(rouen.maxAlt, 0.08);
  // De nouvelles villes de l'app gardent les lieux reçus.
  labels.setCities([{ name: 'Lyon', lon: 4.83, lat: 45.76, pop: 2e6 }]);
  assert.equal(labels.items.length, 1 + 3);
// Fin du test.
});
