import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import { lireEntier } from './lecture';       // fonction testée

test('lit un entier écrit en texte', () => {   // cas nominal
  assert.equal(lireEntier('42', 7), 42);      // la valeur de la variable l'emporte
});

test('garde le repli quand la variable manque', () => {   // variable absente ou vide
  assert.equal(lireEntier(undefined, 7), 7);  // variable absente
  assert.equal(lireEntier('', 7), 7);         // variable vide
});

test('garde le repli quand la valeur est invalide', () => {   // valeurs refusées
  assert.equal(lireEntier('abc', 7), 7);      // texte
  assert.equal(lireEntier('0', 7), 7);        // zéro
  assert.equal(lireEntier('-3', 7), 7);       // négatif
  assert.equal(lireEntier('2.5', 7), 7);      // décimal
});
