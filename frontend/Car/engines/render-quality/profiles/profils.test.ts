import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { budgetsDuProfil, gammeDe, profilDeLaGamme } from './profils.ts'; // fonctions testées

test('un ordinateur est en haute gamme', () => {   // ENF-11
  assert.equal(gammeDe({ tactile: false, coeurs: 2 }), 'haute');          // souris : ordinateur, quels que soient ses cœurs
});

test('un téléphone se juge à sa mémoire, sinon à ses cœurs', () => {   // Chrome donne la mémoire, Safari non
  assert.equal(gammeDe({ tactile: true, coeurs: 8, memoire: 2 }), 'basse');     // 2 Go
  assert.equal(gammeDe({ tactile: true, coeurs: 8, memoire: 4 }), 'moyenne');   // 4 Go
  assert.equal(gammeDe({ tactile: true, coeurs: 4, memoire: 8 }), 'haute');     // 8 Go
  assert.equal(gammeDe({ tactile: true, coeurs: 6 }), 'haute');                 // iPhone 15 : six cœurs
  assert.equal(gammeDe({ tactile: true, coeurs: 4 }), 'basse');                 // quatre cœurs
});

test('chaque gamme part d’un profil, et les budgets baissent avec le profil', () => {   // 9.7
  assert.deepEqual([profilDeLaGamme.haute, profilDeLaGamme.moyenne, profilDeLaGamme.basse], ['haut', 'moyen', 'bas']);   // Auto suit l'appareil
  assert.ok(budgetsDuProfil.haut.resolution > budgetsDuProfil.moyen.resolution);   // haut au-dessus de moyen
  assert.ok(budgetsDuProfil.moyen.resolution > budgetsDuProfil.bas.resolution);    // moyen au-dessus de bas
  assert.equal(budgetsDuProfil.bas.lissage, false);                       // pas de lissage en bas de gamme
  assert.ok(budgetsDuProfil.haut.tuiles < budgetsDuProfil.moyen.tuiles && budgetsDuProfil.moyen.tuiles < budgetsDuProfil.bas.tuiles);   // moins de tuiles en descendant
  assert.ok(budgetsDuProfil.haut.dessin > budgetsDuProfil.moyen.dessin && budgetsDuProfil.moyen.dessin > budgetsDuProfil.bas.dessin);   // moins de temps de dessin en descendant
  assert.ok(budgetsDuProfil.haut.atmosphere > budgetsDuProfil.moyen.atmosphere && budgetsDuProfil.moyen.atmosphere > budgetsDuProfil.bas.atmosphere);   // moins de pas d'atmosphère en descendant
});
