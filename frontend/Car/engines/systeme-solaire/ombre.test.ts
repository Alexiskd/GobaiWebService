import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { basculerOmbre, ombreActive, ombreEnFondu, partAuFondu, partDOmbre, sAbonnerALOmbre } from './ombre.ts';   // état testé

test('le fondu de l’ombre part et arrive en douceur, puis tient la part voulue ; sans durée, il saute à la fin', () => {   // ENF-22
  assert.equal(partAuFondu(1, 0, 0, 600), 1);                              // au départ : la part de départ
  assert.equal(partAuFondu(1, 0, 300, 600), 0.5);                          // à mi-chemin : la moitié
  assert.ok(partAuFondu(0, 1, 60, 600) < 0.03);                            // le départ se fait en douceur
  assert.equal(partAuFondu(1, 0, 600, 600), 0);                            // à la fin : la part voulue
  assert.equal(partAuFondu(1, 0, 5000, 600), 0);                           // et ensuite
  assert.equal(partAuFondu(1, 0, 0, 0), 0);                                // moins d'animations : tout de suite
});

test('le bouton Ombre retire l’ombre en fondu, puis la rend sans saut, même en plein fondu', () => {   // 6.5, ENF-22 ; P1
  Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });  // appareil sans préférence de mouvement
  let annonces = 0;                                                       // changements reçus
  const desabonner = sAbonnerALOmbre(() => (annonces += 1));              // abonné comme le bouton de la barre
  assert.equal(ombreActive(), true);                                      // la Terre s'ouvre dans son ombre (P1)
  assert.equal(partDOmbre(0), 1);                                         // ombre entière
  basculerOmbre(1000);                                                    // premier appui
  assert.equal(ombreActive(), false);                                     // ombre retirée
  assert.ok(ombreEnFondu(1300));                                          // le fondu est en cours
  assert.equal(partDOmbre(1300), 0.5);                                    // à mi-chemin
  basculerOmbre(1300);                                                    // second appui, en plein fondu
  assert.equal(partDOmbre(1300), 0.5);                                    // l'ombre repart de là, sans saut
  assert.equal(partDOmbre(1900), 1);                                      // puis revient entière
  assert.equal(ombreEnFondu(1900), false);                                // le fondu est fini
  assert.equal(annonces, 2);                                              // le bouton a suivi chaque appui
  desabonner();                                                           // plus d'alerte
});
