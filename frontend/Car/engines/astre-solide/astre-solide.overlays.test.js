// Tests des paramètres de l'astre redessinés sur le globe CesiumJS (node --test via tsx).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOON_LABEL_FADES, MOON_LABEL_HIDE_RADII, OVERLAYS, deferred, fadeRadii, moonPlaces, splitLines } from './astre-solide.overlays.js';

test('lignes : coupées au saut de l’antiméridien, morceaux d’au moins deux points', () => {
  // Une ligne qui passe de 179° à −179° : deux morceaux.
  assert.deepEqual(splitLines([[170, 0, 179, 1, -179, 1, -170, 2]]), [[170, 0, 179, 1], [-179, 1, -170, 2]]);
  // Un point seul : ignoré ; liste absente : rien.
  assert.deepEqual(splitLines([[10, 10]]), []);
  assert.deepEqual(splitLines(null), []);
});

test('distance d’effacement des noms selon leur rang', () => {
  assert.equal(fadeRadii(0), 0.6); assert.equal(fadeRadii(50), 0.25); assert.equal(fadeRadii(500), 0.1);
});

test('lieux de la Lune : seulement les types choisis', () => {
  const f = [{ name: 'Apollo 11', type: 'landing', lon: 23, lat: 0.6, tier: 0 }, { name: 'Tycho', type: 'crater', lon: -11, lat: -43, tier: 1 }];
  assert.deepEqual(moonPlaces(new Set(['landing']), f).map((p) => p.text), ['Apollo 11']);
  assert.equal(moonPlaces([], f).length, 0);
});

test('table : chaque paramètre lit l’état de l’app et ses données', () => {
  const byId = Object.fromEntries(OVERLAYS.map((d) => [d.id, d]));
  // Frontières : suivent l'interrupteur et les données reçues.
  assert.equal(byId.borders.want({ bordersOn: true }), true);
  assert.deepEqual(byId.borders.data({ borderData: { lines: [[0, 0, 1, 1]] } }), [[0, 0, 1, 1]]);
  // Littoraux : toujours avec l'interrupteur (découpage net de loin), relayés de près par les tuiles des rues.
  assert.equal(byId.coasts.want({ coastsOn: true, coastsFromTiles: true }), true);
  assert.equal(byId.coasts.want({ coastsOn: false }), false);
  assert.ok(byId.coasts.nearKm > 0);
  // Villes : plus de calque CesiumJS (étiquettes HTML placées par le globe) ; lieux de la Lune : repères HTML.
  assert.equal(byId.cities, undefined); assert.equal(byId['moon-places'].html, true);
  // Volcans en éruption retirés.
  assert.equal(byId.volcanoes, undefined);
  // Rues : seulement quand le calque des rues est posé sur la Terre.
  assert.equal(byId.roads.want({ tiledById: { earth: { tiles: { overlay: { id: 'earth-roads' } } } } }), true);
  assert.equal(byId.roads.want({}), false);
});

test('Lune : continents et pays suivent l’interrupteur, noms en fondu enchaîné (continents de loin, pays de près)', () => {
  const byId = Object.fromEntries(OVERLAYS.map((d) => [d.id, d]));
  for (const id of ['moon-continent-borders', 'moon-borders', 'moon-continents', 'moon-countries']) {
    assert.equal(byId[id].body, 'moon'); assert.equal(byId[id].want({ moonCountriesOn: true }), true); assert.equal(byId[id].want({}), false);
  }
  // Noms des continents : à plat, en tuiles (moteur des noms de la Terre) ; noms des pays : repères.
  assert.equal(byId['moon-continents'].kind, 'imagery'); assert.equal(byId['moon-countries'].kind, 'labels');
  // Continents : invisibles de près, entiers de loin ; pays : l'inverse.
  assert.equal(MOON_LABEL_FADES.continent[1], 0); assert.equal(MOON_LABEL_FADES.continent[3], 1);
  assert.equal(MOON_LABEL_FADES.country[1], 1); assert.equal(MOON_LABEL_FADES.country[3], 0);
});

test('calcul différé : null à la première demande, le résultat ensuite', async () => {
  let n = 0; const get = deferred(() => { n++; return [1]; });
  assert.equal(get(), null);
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(get(), [1]); assert.deepEqual(get(), [1]); assert.equal(n, 1);
});

test('noms de la Lune : cachés de loin, bien après la fin de leur fondu', () => {
  // Au-delà de 12 rayons, la Lune fait moins de la moitié de la largeur d'un téléphone : plus aucun nom.
  assert.equal(MOON_LABEL_HIDE_RADII, 12);
  // Le fondu entre pays et continents (jusqu'à 1,5 rayon) est fini bien avant.
  for (const fade of Object.values(MOON_LABEL_FADES)) assert.ok(fade[2] < MOON_LABEL_HIDE_RADII);
});
