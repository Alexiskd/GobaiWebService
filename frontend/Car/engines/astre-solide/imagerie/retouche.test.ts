import assert from 'node:assert/strict';                                    // assertions strictes de Node
import { test } from 'node:test';                                           // lanceur de tests de Node
import { arretsAuxPoles, effaceeAuxPoles, opaciteAuxPoles, regionDuMonde } from './retouche.ts';   // fonctions testées

/** Effacement de Kaguya vers les pôles, en degrés. */
const KAGUYA: [number, number] = [70, 84];

test('une source s’efface vers les deux pôles, en fondu de la première latitude à la seconde', () => {   // EF-402 : bandes d'orbites de Kaguya aux pôles
  assert.equal(opaciteAuxPoles(0, KAGUYA), 1);                             // l'équateur, entier
  assert.equal(opaciteAuxPoles(70, KAGUYA), 1);                            // encore entière au début du fondu
  assert.equal(opaciteAuxPoles(77, KAGUYA), 0.5);                          // à mi-chemin
  assert.equal(opaciteAuxPoles(-77, KAGUYA), 0.5);                         // de même au sud
  assert.equal(opaciteAuxPoles(84, KAGUYA), 0);                            // effacée
  assert.equal(opaciteAuxPoles(-90, KAGUYA), 0);                           // jusqu'au pôle
});

test('une tuile tout entière au-delà de l’effacement n’est pas demandée', () => {   // aucune requête inutile
  assert.equal(effaceeAuxPoles(90, 84, KAGUYA), true);                     // calotte nord
  assert.equal(effaceeAuxPoles(-84, -90, KAGUYA), true);                   // calotte sud
  assert.equal(effaceeAuxPoles(90, 67.5, KAGUYA), false);                  // une part reste visible
  assert.equal(effaceeAuxPoles(90, -90, KAGUYA), false);                   // une tuile du premier niveau
});

test('le dégradé d’une tuile suit le fondu, avec un arrêt à chaque changement de pente', () => {   // dégradé exact en grille géographique
  assert.deepEqual(arretsAuxPoles(90, 45, KAGUYA), [[0, 0], [6 / 45, 0], [20 / 45, 1], [1, 1]]);   // tuile de 45° : effacée en haut, entière en bas
  assert.deepEqual(arretsAuxPoles(80, 75, KAGUYA), [[0, 4 / 14], [1, 9 / 14]]);   // dans le fondu : deux arrêts suffisent
  const premier = arretsAuxPoles(90, -90, KAGUYA);                        // tuile du premier niveau, de pôle à pôle
  assert.equal(premier.length, 6);                                         // ses deux bords et les quatre coudes
  assert.deepEqual(premier.map(([, opacite]) => opacite), [0, 0, 1, 1, 0, 0]);   // effacée aux deux pôles, entière au milieu
});

test('la teinte d’une tuile se lit dans la région de l’image du monde qu’elle couvre', () => {   // EF-402 : carte en couleurs du CGI Moon Kit
  assert.deepEqual(regionDuMonde([-180, -90, 0, 90], 2048, 1024), [0, 0, 1024, 1024]);   // moitié ouest
  assert.deepEqual(regionDuMonde([0, 0, 45, 45], 2048, 1024), [1024, 256, 256, 256]);   // tuile du niveau 2, au nord-est du centre
});
