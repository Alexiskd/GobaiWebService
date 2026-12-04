import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { avancer, chargementEnCours, ETAPES, sAbonnerAuChargement, terminer } from './chargement.ts';   // état testé

test('la barre avance étape par étape, jamais en arrière, puis s’arrête à la fin', () => {   // EF-1501, EF-1503
  let alertes = 0;                                                        // avancées reçues
  sAbonnerAuChargement(() => (alertes += 1));                             // abonné comme l'écran de chargement
  assert.deepEqual(chargementEnCours(), { part: ETAPES.interface, fini: false });   // l'interface est déjà là
  avancer(ETAPES.astres);                                                 // listing reçu avant le moteur
  avancer(ETAPES.moteur);                                                 // le moteur, plus tôt dans la barre
  assert.equal(chargementEnCours().part, ETAPES.astres);                  // la barre ne recule pas
  terminer();                                                             // première image
  terminer();                                                             // une seconde fin ne change rien
  avancer(ETAPES.carte);                                                  // une étape après la fin non plus
  assert.deepEqual(chargementEnCours(), { part: 1, fini: true });         // chargement fini
  assert.equal(alertes, 2);                                               // deux changements : l'avancée, puis la fin
});
