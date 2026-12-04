import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import { catalogue } from './catalogue';      // catalogue testé

/** Identifiants d'une famille, dans l'ordre du catalogue. */
function famille(nom: string): string[] {
  return catalogue.filter((entree) => entree.famille === nom).map((entree) => entree.id);   // entrées de la famille
}

test('le catalogue suit les familles de l’annexe B', () => {   // EF-201
  assert.deepEqual(famille('etoile'), ['soleil']);                                       // une étoile
  assert.deepEqual(famille('planete-solide'), ['mercure', 'venus', 'terre', 'mars']);    // planètes solides
  assert.deepEqual(famille('planete-geante'), ['jupiter', 'saturne', 'uranus', 'neptune']); // planètes géantes
  assert.deepEqual(famille('planete-naine'), ['ceres', 'pluton', 'eris', 'haumea', 'makemake']); // les cinq de l'UAI
});

test('les dix-neuf satellites sphériques, plus Phobos et Deimos', () => {   // EF-202
  const satellites = famille('satellite');                  // satellites naturels
  const spheriques = satellites.filter((id) => id !== 'phobos' && id !== 'deimos'); // liste de référence
  assert.equal(spheriques.length, 19);                      // la Lune, 4, 7, 5, Triton et Charon
  assert.deepEqual(satellites.slice(1, 3), ['phobos', 'deimos']);   // satellites de Mars, juste après la Lune
});

test('chaque parent précède ses satellites, chaque code est unique', () => {   // ordre du listing
  const vus = new Set<string>();                            // identifiants déjà rencontrés
  for (const { id, parent } of catalogue) {                 // dans l'ordre du catalogue
    assert.ok(parent === null || vus.has(parent), `${id} avant ${parent}`);   // parent déjà listé
    vus.add(id);                                            // l'astre peut devenir parent
  }
  assert.equal(vus.size, catalogue.length);                 // aucun identifiant en double
  assert.equal(new Set(catalogue.map((entree) => entree.naif)).size, catalogue.length);   // aucun code NAIF en double
});

test('chaque astre a un nom en français et en anglais', () => {   // les noms viennent du serveur, pas de l'affichage
  for (const { noms } of catalogue) assert.ok(noms.fr.length > 0 && noms.en.length > 0);   // deux langues
});
