import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import { couchesDe } from './couches';        // table testée

test('la Terre a pour fond par défaut Sentinel-2 cloudless 2016, en CC BY 4.0', () => {   // EF-204, EF-302
  const [fond] = couchesDe('terre');                                    // première couche de la Terre
  assert.equal(fond.id, 'sentinel-2-2016');                             // l'année ouverte à tout usage
  assert.match(fond.credit, /EOX IT Services GmbH/);                    // attribution exigée par la licence
});

test('chaque adresse de tuiles est en HTTPS, sans clé, avec ses trois coordonnées', () => {   // chapitre 8 : sources sans clé
  for (const couche of couchesDe('terre')) {   // chaque couche servie
    assert.match(couche.tuiles, /^https:\/\//);                         // jamais de contenu mixte
    for (const coordonnee of ['{z}', '{x}', '{y}']) assert.ok(couche.tuiles.includes(coordonnee), coordonnee);   // niveau, colonne, rangée
    assert.doesNotMatch(couche.tuiles, /key|token|apikey/i);            // aucune clé dans l'adresse
    assert.ok(couche.niveaux[0] <= couche.niveaux[1]);                  // niveaux dans l'ordre
  }
});

test('un astre sans carte n’a aucune couche, et la table ne se modifie pas de l’extérieur', () => {   // EF-203 s'appuiera sur ce vide
  assert.deepEqual(couchesDe('io'), []);                                // pas encore de carte pour Io
  couchesDe('terre').pop();                                             // un appelant vide sa copie
  assert.equal(couchesDe('terre').length, 1);                           // la table reste entière
});
