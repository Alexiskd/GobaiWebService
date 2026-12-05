import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { Palier } from './palier.ts';                                     // classe testée

/** Note une suite de charges ; rend le palier atteint. */
function noter(palier: Palier, charges: number[]): number {
  for (const charge of charges) palier.noter(charge);                    // une charge par fenêtre de deux secondes
  return palier.valeur;                                                   // palier atteint
}

test('une charge trop haute qui dure fait monter le palier, jusqu’à 3', () => {   // ENF-03
  const palier = new Palier();                                            // appareil frais
  assert.equal(noter(palier, [1.5, 1.5]), 0);                             // quatre secondes : encore rien
  assert.equal(noter(palier, [1.5]), 1);                                  // six secondes : un palier
  assert.equal(noter(palier, Array(30).fill(2)), 3);                      // le palier s'arrête à 3
});

test('une charge trop haute passagère ne change rien', () => {   // un à-coup n'est pas une surchauffe
  assert.equal(noter(new Palier(), [1.5, 1.5, 1, 1.5, 1.5, 1]), 0);       // jamais trois fenêtres tendues de suite
});

test('trente secondes à l’heure font redescendre d’un palier', () => {   // essai de budgets plus hauts
  const palier = new Palier();                                            // appareil frais
  noter(palier, [2, 2, 2, 2, 2, 2]);                                      // deux paliers
  assert.equal(noter(palier, Array(14).fill(1)), 2);                      // 28 secondes : encore 2
  assert.equal(noter(palier, [1]), 1);                                    // 30 secondes : un de moins
});
