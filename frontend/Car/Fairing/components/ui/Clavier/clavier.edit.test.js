// Tests de l'édition de texte du clavier intégré : node --test clavier.edit.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteBack, insertText, wantsCapital } from './clavier.edit.js';

test('insertion au curseur, à la place d’une sélection, et dans la limite du champ', () => {
  assert.deepEqual(insertText('Pais', 2, 2, 'r'), { value: 'Paris', caret: 3 });
  assert.deepEqual(insertText('Paris', 0, 5, 'L'), { value: 'L', caret: 1 });
  // Sélection donnée à l'envers, ou hors du texte.
  assert.deepEqual(insertText('abc', 3, 1, 'X'), { value: 'aX', caret: 2 });
  assert.deepEqual(insertText('abc', 99, 99, 'd'), { value: 'abcd', caret: 4 });
  // Longueur maximale : rien n'est ajouté au-delà.
  assert.deepEqual(insertText('abcd', 4, 4, 'e', 4), { value: 'abcd', caret: 4 });
  assert.deepEqual(insertText('abcd', 1, 3, 'xyz', 4), { value: 'axyd', caret: 3 });
});

test('effacement : la sélection, sinon le caractère visible avant le curseur', () => {
  assert.deepEqual(deleteBack('Paris', 5, 5), { value: 'Pari', caret: 4 });
  assert.deepEqual(deleteBack('Paris', 1, 4), { value: 'Ps', caret: 1 });
  assert.deepEqual(deleteBack('Paris', 0, 0), { value: 'Paris', caret: 0 });
  // Lettre et accent combinant : effacés ensemble.
  assert.deepEqual(deleteBack('é', 2, 2), { value: '', caret: 0 });
  // Émoji sur deux unités : effacé en entier.
  assert.deepEqual(deleteBack('a🌍', 3, 3), { value: 'a', caret: 1 });
});

test('majuscule automatique au début et après une fin de phrase', () => {
  assert.equal(wantsCapital('', 0), true);
  assert.equal(wantsCapital('  ', 2), true);
  assert.equal(wantsCapital('Bonjour. ', 9), true);
  assert.equal(wantsCapital('Bonjour.', 8), false);
  assert.equal(wantsCapital('Bonjour ', 8), false);
  assert.equal(wantsCapital('Où ? ', 5), true);
  assert.equal(wantsCapital('ligne\n', 6), true);
  // Seul le texte avant le curseur compte.
  assert.equal(wantsCapital('Bonjour. Paris', 9), true);
});
