// Tests de l'encodeur Data Matrix.
import test from 'node:test';
import assert from 'node:assert/strict';
import { codewords, dataMatrix, dataMatrixPath, encodeAscii } from './dataMatrix.js';

test('exemple de la norme ISO/IEC 16022 : « 123456 » en 10×10', () => {
  const { size, words } = codewords('123456');
  assert.equal(size[0], 10);
  assert.deepEqual(words, [142, 164, 186, 114, 25, 5, 88, 102]);
});

test('ASCII : paires de chiffres compactées, octets UTF-8 par Upper Shift', () => {
  assert.deepEqual(encodeAscii('A1'), [66, 50]);
  assert.deepEqual(encodeAscii('99'), [229]);
  assert.deepEqual(encodeAscii('é'), [235, 195 - 127, 235, 169 - 127]);
});

test('taille choisie selon la longueur, motifs de repérage en place', () => {
  const url = 'https://www.gobaispace.com/api/v1/authenticite/verifier?v=2.0.0&b=360362e&d=20261129&s=AbCdEfGhIjKlMnOp';
  const { size, modules } = dataMatrix(url);
  assert.equal(size, 40);
  // Bord gauche et bord bas pleins.
  assert.ok(modules.every((row) => row[0]));
  assert.ok(modules[size - 1].every(Boolean));
  // Bord haut : un module sur deux.
  assert.ok(modules[0].every((v, x) => v === (x % 2 === 0)));
  assert.ok(dataMatrixPath({ modules }).startsWith('M2 2h1v1h-1z'));
});

test('texte trop long refusé', () => {
  assert.throws(() => dataMatrix('x'.repeat(200)), RangeError);
});
