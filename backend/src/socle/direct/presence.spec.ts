import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import { Presence } from './presence';        // classe testée

test('compte les entrées et les sorties', () => {   // comptage simple
  const presence = new Presence(3);           // trois places
  presence.entrer();                          // premier visiteur
  presence.entrer();                          // deuxième visiteur
  presence.sortir();                          // l'un des deux s'en va
  assert.equal(presence.visiteurs, 1);        // il en reste un
});

test('est complet quand le plafond est atteint, puis se libère', () => {   // plafond atteint, puis libéré
  const presence = new Presence(2);           // deux places
  presence.entrer();                          // une place prise
  assert.equal(presence.complet, false);      // il reste une place
  presence.entrer();                          // la dernière place est prise
  assert.equal(presence.complet, true);       // plafond atteint
  presence.sortir();                          // un visiteur s'en va
  assert.equal(presence.complet, false);      // une place est de nouveau libre
});

test('ne descend jamais sous zéro', () => {   // garde-fou du compteur
  const presence = new Presence(1);           // une seule place
  presence.sortir();                          // sortie sans entrée, comme une coupure comptée deux fois
  assert.equal(presence.visiteurs, 0);        // le compteur reste à zéro
});
