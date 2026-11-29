// Importe test, le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict, pour les vérifications.
import assert from 'node:assert/strict';
// Ce qui est testé.
import { MOON_CONTINENTS, MOON_COUNTRIES, continentAt, continentLabels, countryAt, countryLabels, countryOfSite, landingSites, moonBorders, moonContinentBorders } from './moonCountries.jsx';

// Test : le rattachement des sites.
test('sites : chaque alunissage revient au pays de sa fusée', () => {
  assert.equal(countryOfSite('Apollo 11').id, 'apollonie');
  assert.equal(countryOfSite('Luna 9').id, 'lunovie');
  assert.equal(countryOfSite('Lunokhod 1').id, 'lunovie');
  assert.equal(countryOfSite('Chang’e 4').id, 'guanghanie');
  assert.equal(countryOfSite('Chandrayaan-3').id, 'chandrapur');
  assert.equal(countryOfSite('SLIM').id, 'kaguyakuni');
  assert.equal(countryOfSite('IM-1 Odysseus').id, 'apollonie');
  // Tous les sites d'alunissage de l'app ont un pays.
  assert.ok(landingSites().length >= 15);
// Fin du test.
});

// Test : le découpage.
test('découpage : chaque site dans son pays, frontières lissées entre pays différents', () => {
  // Sur chaque site : son propre pays.
  for (const s of landingSites()) assert.equal(countryAt(s.lon, s.lat), s.country);
  // Chaque pays garde au moins un morceau, et tous les points ont un pays.
  const seen = new Set(); for (let lat = -88; lat <= 88; lat += 4) for (let lon = -178; lon <= 178; lon += 4) { const c = countryAt(lon, lat); assert.ok(c); seen.add(c); }
  assert.equal(seen.size, MOON_COUNTRIES.length);
  // Des frontières, au format des frontières de la Terre, faites de courbes (beaucoup de points).
  const b = moonBorders();
  assert.ok(b.length > 0);
  assert.ok(b.every((l) => l.length >= 4 && l.length % 2 === 0));
  assert.ok(b.reduce((n, l) => n + l.length / 2, 0) > 1000);
  // De part et d'autre d'un point de frontière (2° de chaque côté), deux pays différents, sur la plupart des points.
  let split = 0, total = 0;
  for (const l of b) for (let k = 2; k + 3 < l.length; k += 20) {
    const [lon0, lat0, lon1, lat1] = [l[k - 2], l[k - 1], l[k], l[k + 1]];
    if (Math.abs(lon1 - lon0) > 180 || Math.abs(lat1) > 70) continue;
    const dLon = lat1 - lat0, dLat = -(lon1 - lon0), n = Math.hypot(dLon, dLat) || 1;
    total++;
    if (countryAt(lon1 + (dLon / n) * 2, lat1 + (dLat / n) * 2) !== countryAt(lon1 - (dLon / n) * 2, lat1 - (dLat / n) * 2)) split++;
  }
  assert.ok(total > 20 && split / total > 0.8);
// Fin du test.
});

// Test : les continents.
test('continents : neuf régions, chaque germe dans son continent, frontières et noms', () => {
  assert.equal(MOON_CONTINENTS.length, 9);
  for (const c of MOON_CONTINENTS) for (const [lon, lat] of c.seeds) assert.equal(continentAt(lon, lat), c.id);
  // Chaque continent garde sa place (au moins 3 % de la Lune).
  const area = {}; let tot = 0;
  for (let lat = -89; lat <= 89; lat += 2) for (let lon = -179; lon <= 179; lon += 2) { const w = Math.cos((lat * Math.PI) / 180); tot += w; const c = continentAt(lon, lat); area[c] = (area[c] || 0) + w; }
  for (const c of MOON_CONTINENTS) assert.ok(area[c.id] / tot > 0.03, c.id);
  // Frontières et noms.
  assert.ok(moonContinentBorders().length > 0);
  assert.deepEqual(continentLabels().map((l) => l.id), MOON_CONTINENTS.map((c) => c.id));
// Fin du test.
});

// Test : les noms et leur descendance.
test('noms : un par pays, posés sur la capitale, descendance du plus ancien au pays', () => {
  const labels = countryLabels();
  assert.equal(labels.length, MOON_COUNTRIES.length);
  // Apollonie sur Apollo 11.
  const ap = labels.find((x) => x.id === 'apollonie');
  assert.deepEqual([ap.lon, ap.lat], [23.473, 0.674]);
  // Chaque descendance finit par le nom du pays.
  for (const c of MOON_COUNTRIES) assert.equal(c.descent.at(-1).term, c.name);
// Fin du test.
});
