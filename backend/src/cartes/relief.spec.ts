import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import { reliefDe } from './relief';          // table testée

test('la Terre a un seul relief, le relief réel, lu sur des tuiles Terrarium ouvertes', () => {   // EF-307, EF-1204 ; chapitre 8
  const relief = reliefDe('terre');           // relief de la Terre
  assert.ok(relief);                          // servi
  assert.equal(relief.encodage, 'terrarium'); // altitudes codées sur trois couleurs
  assert.match(relief.tuiles, /^https:\/\/.*\{z\}\/\{x\}\/\{y\}\.png$/);   // adresse d'une tuile, sans clé
  assert.ok(!/key=|token=/i.test(relief.tuiles));   // aucune clé (8.1)
  const [premier, dernier] = relief.niveaux;  // niveaux lus
  assert.ok(premier >= 1 && premier < dernier && dernier <= 15, `${relief.niveaux}`);   // du zoom au dernier niveau servi
  assert.equal(relief.plancher, 0);           // la mer au niveau zéro
});

test('le relief monte en fondu en descendant, sans interrupteur', () => {   // EF-307, ENF-22 ; 4.1
  const [haut, bas] = reliefDe('terre')?.apparition ?? [0, 0];   // altitudes du fondu
  assert.ok(haut > bas && bas > 0, `${haut} ${bas}`);   // lisse de loin, entier de près
});

test('l’attribution du relief cite chaque jeu de données exigé', () => {   // EF-303 ; chapitre 8
  const credit = reliefDe('terre')?.credit ?? '';   // attribution servie
  for (const jeu of ['ArcticDEM', 'Geoscience Australia', 'Österreich', 'Open Government Licence – Canada', 'EU-DEM', 'ETOPO1', 'INEGI', 'Land Information New Zealand', 'Kartverket', 'Environment Agency', 'U.S. Geological Survey']) {   // jeux de données de la liste exigée
    assert.ok(credit.includes(jeu), jeu);     // cité
  }
});

test('la Lune, Mars et Mercure ont leur relief, servi par le serveur en grille géographique ; les autres astres restent lisses', () => {   // EF-403
  for (const id of ['lune', 'mars', 'mercure']) {   // chaque astre de NASA Trek
    const relief = reliefDe(id);              // son relief
    assert.ok(relief, id);                    // servi
    assert.equal(relief.grille, 'geographique', id);   // deux tuiles au premier niveau
    assert.equal(relief.tuiles, `/api/v1/cartes/relief/${id}/{z}/{x}/{y}`, id);   // route du serveur, sur la même origine
    assert.equal(relief.encodage, 'terrarium', id);   // même lecture que la Terre
    assert.ok(relief.niveaux[0] >= 1 && relief.niveaux[0] < relief.niveaux[1], id);   // lu au zoom seulement
    assert.deepEqual(relief.apparition, reliefDe('terre')?.apparition, id);   // même fondu que la Terre
    assert.equal(relief.plancher, null, id);  // pas de mer
    assert.match(relief.credit, /NASA Solar System Treks$/, id);   // équipes, puis le service
  }
  assert.equal(reliefDe('terre')?.grille, 'web-mercator');   // la Terre en Web Mercator
  assert.equal(reliefDe('soleil'), null);     // pas de relief
  assert.equal(reliefDe('venus'), null);      // Vénus sans relief (EF-403 ne la nomme pas)
});
