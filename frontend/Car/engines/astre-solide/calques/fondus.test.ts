import assert from 'node:assert/strict';                                    // assertions strictes de Node
import { test } from 'node:test';                                           // lanceur de tests de Node
import { fondu, opaciteCalque } from './fondus.ts';                         // fonctions testées

test('un fondu va de 0 au-dessus de sa première borne à 1 sous la seconde, en douceur', () => {   // EF-308 : rien ne bascule d'un coup
  assert.equal(fondu(40_000, [30_000, 12_000]), 0);                         // au-dessus : invisible
  assert.equal(fondu(21_000, [30_000, 12_000]), 0.5);                       // à mi-chemin : à moitié
  assert.equal(fondu(5_000, [30_000, 12_000]), 1);                          // au-dessous : entier
  assert.ok(fondu(29_000, [30_000, 12_000]) < 0.01);                        // départ en douceur
});

test('un calque apparaît en descendant, ou disparaît, ou les deux ; sans fondu, il reste entier', () => {   // 4.1 : l'altitude seule décide
  assert.equal(opaciteCalque({ apparition: null, disparition: null }, 1e7), 1);   // toujours visible
  assert.equal(opaciteCalque({ apparition: [150_000, 60_000], disparition: null }, 1e6), 0);   // les rues, vues de loin : absentes
  assert.equal(opaciteCalque({ apparition: [150_000, 60_000], disparition: null }, 1_000), 1);   // de près : entières
  assert.equal(opaciteCalque({ apparition: null, disparition: [800_000, 400_000] }, 1e7), 1);   // les littoraux, vus de l'espace : entiers
  assert.equal(opaciteCalque({ apparition: null, disparition: [800_000, 400_000] }, 100_000), 0);   // de près : partis
  assert.equal(opaciteCalque({ apparition: [500, 100], disparition: [400, 200] }, 300), 0.5 * 0.5);   // les deux fondus, chacun à mi-chemin, se multiplient
});
