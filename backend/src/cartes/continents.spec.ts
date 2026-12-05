import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import { continentsDe } from './continents';  // table testée

test('les sept continents de la Terre sont nommés en français et en anglais, chacun à son centre', () => {   // EF-312
  const continents = continentsDe('terre');   // continents de la Terre
  assert.ok(continents);                      // servis
  assert.deepEqual(continents.lieux.map((lieu) => lieu.noms.fr), ['Afrique', 'Amérique du Nord', 'Amérique du Sud', 'Antarctique', 'Asie', 'Europe', 'Océanie']);   // les sept
  for (const { noms, longitude, latitude } of continents.lieux) {   // chaque lieu
    assert.ok(noms.en.length > 0, noms.fr);   // nom anglais
    assert.ok(Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90, noms.fr);   // place valide
  }
  const [haut, bas] = continents.disparition; // altitudes du fondu
  assert.ok(haut > bas && bas > 0);           // visibles de loin, effacés de près
  assert.equal(continentsDe('lune'), null);   // les régions de la Lune viendront au lot 5
});
