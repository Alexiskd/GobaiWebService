// Tests des dispositions du clavier intégré : node --test clavier.layouts.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS, SYMBOLS, hasShift, latinFallback, layoutFor, rowsOf, scriptOf, upperKey, variantsOf } from './clavier.layouts.js';

test('chaque langue reçoit la disposition de son écriture', () => {
  // Latin : AZERTY en français, QWERTZ en allemand, ñ en espagnol, QWERTY ailleurs (code de pays ignoré).
  assert.equal(layoutFor('fr', 'Latn').id, 'azerty');
  assert.equal(layoutFor('de', 'Latn').id, 'qwertz');
  assert.equal(layoutFor('es-MX', 'Latn').id, 'qwertyEs');
  assert.equal(layoutFor('en', 'Latn').id, 'qwerty');
  assert.equal(layoutFor('pt-BR', 'Latn').id, 'qwerty');
  // Autres écritures.
  assert.equal(layoutFor('ru', 'Cyrl').id, 'cyrillic');
  assert.equal(layoutFor('uk', 'Cyrl').id, 'cyrillicUk');
  assert.equal(layoutFor('el', 'Grek').id, 'greek');
  assert.equal(layoutFor('ar', 'Arab').id, 'arabic');
  assert.equal(layoutFor('fa', 'Arab').id, 'arabic');
  assert.equal(layoutFor('he', 'Hebr').id, 'hebrew');
  assert.equal(layoutFor('hi', 'Deva').id, 'devanagari');
  // Écritures à composition : aucune disposition, le clavier du téléphone reste utilisé.
  assert.equal(layoutFor('zh-CN', 'Hans'), null);
  assert.equal(layoutFor('ja', 'Jpan'), null);
  assert.equal(layoutFor('ko', 'Kore'), null);
  // Écriture devinée par le navigateur, et alphabet latin d'appoint.
  assert.equal(scriptOf('ru'), 'Cyrl');
  assert.equal(scriptOf('fr'), 'Latn');
  assert.equal(layoutFor('ar').id, 'arabic');
  assert.equal(latinFallback('ru').id, 'qwerty');
});

test('chaque disposition tient sur un téléphone et n’a aucune touche en double', () => {
  for (const layout of Object.values(LAYOUTS)) {
    for (const rows of [layout.rows, layout.alt].filter(Boolean)) {
      // Trois rangées, douze touches au plus par rangée, une touche = un caractère visible.
      assert.equal(rows.length, 3, layout.id);
      for (const row of rows) assert.ok(row.length >= 7 && row.length <= 12, `${layout.id} : ${row.length} touches`);
      const all = rows.flat();
      assert.equal(new Set(all).size, all.length, `${layout.id} : touche en double`);
    }
    // Les 26 lettres de l'alphabet latin sont toutes là.
    if (layout.script === 'Latn') for (const c of 'abcdefghijklmnopqrstuvwxyz') assert.ok(layout.rows.flat().includes(c), `${layout.id} : ${c}`);
  }
  // Russe : les 33 lettres, dont deux en appui long.
  const ru = [...LAYOUTS.cyrillic.rows.flat(), ...Object.values(LAYOUTS.cyrillic.variants).flat()];
  assert.equal(new Set(ru).size, 33);
  // Hébreu : 22 lettres et 5 formes finales.
  assert.equal(LAYOUTS.hebrew.rows.flat().length, 27);
  // Chiffres et signes : deux pages de trois rangées, sans doublon dans une page.
  for (const pageRows of SYMBOLS) { const all = pageRows.flat(); assert.equal(pageRows.length, 3); assert.equal(new Set(all).size, all.length); }
});

test('majuscules, seconde page et variantes', () => {
  const fr = LAYOUTS.azerty;
  // Majuscules : chaque lettre monte, l'apostrophe et le ß restent.
  assert.deepEqual(rowsOf(fr, 'letters', true)[0].slice(0, 3), ['A', 'Z', 'E']);
  assert.equal(upperKey('ß'), 'ß');
  assert.equal(upperKey('’'), '’');
  assert.equal(upperKey('ς'), 'Σ');
  // Pages de chiffres.
  assert.equal(rowsOf(fr, 'symbols')[0].join(''), '1234567890');
  assert.equal(rowsOf(fr, 'symbols2')[0][0], '[');
  // Variantes : dans la casse de la touche ; aucune pour une lettre sans variante.
  assert.ok(variantsOf(fr, 'e').includes('é'));
  assert.ok(variantsOf(fr, 'E').includes('É'));
  assert.deepEqual(variantsOf(fr, 'q'), []);
  assert.deepEqual(variantsOf(LAYOUTS.cyrillic, 'Е'), ['Ё']);
  // Écritures sans majuscules : ⇧ mène à la seconde page quand il y en a une, sinon il est inutile.
  assert.equal(rowsOf(LAYOUTS.devanagari, 'letters', true)[0][0], 'श');
  assert.equal(rowsOf(LAYOUTS.arabic, 'letters', true), LAYOUTS.arabic.rows);
  assert.equal(hasShift(LAYOUTS.devanagari), true);
  assert.equal(hasShift(LAYOUTS.arabic), false);
  assert.equal(hasShift(fr), true);
});
