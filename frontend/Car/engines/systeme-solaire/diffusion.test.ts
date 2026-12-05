import type { Atmosphere } from '@contrat/astres';                         // atmosphère servie
import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { eclairage, opaciteAuZoom, parametres } from './diffusion.ts';    // fonctions testées

/** Atmosphère de Vénus telle que le serveur la sert. */
const VENUS: Atmosphere = {
  sommet: 100,                                                            // km
  rayleigh: [7.3e-7, 1.7e-6, 4.1e-6],                                     // par m
  hauteurRayleigh: 5,                                                     // km
  mie: [3.2e-5, 3.1e-5, 2.9e-5],                                          // par m
  extinctionMie: [1.05, 1.1, 1.35],                                       // rapport à la diffusion
  hauteurMie: 4,                                                          // km
  asymetrie: 0.7,                                                         // vers l'avant
  nuages: { sommet: 70, couleur: [0.95, 0.9, 0.8] },                      // blanc crème
  translucide: [6000, 1500, 0.3],                                         // au zoom
};

test('les paramètres passent en km : la référence est le sommet des nuages, la coquille contient tout le haut', () => {   // EF-406
  const calcul = parametres(VENUS, [6051.8, 6051.8, 6051.8]);            // Vénus, sphérique
  assert.equal(calcul.haut, 6151.8);                                      // 100 km au-dessus du sol
  assert.ok(calcul.coquille > calcul.haut);                               // la coquille dessinée l'enveloppe
  assert.deepEqual(calcul.reference, [6121.8, 6121.8, 6121.8]);          // sommet des nuages, à 70 km
  assert.ok(Math.abs(calcul.rayleigh[2] - 4.1e-3) < 1e-12);               // 4,1 × 10⁻⁶ par m, soit 4,1 × 10⁻³ par km
  assert.ok(Math.abs(calcul.extinction[2] - 2.9e-2 * 1.35) < 1e-12);      // l'extinction du bleu, plus forte que sa diffusion
  const terre = parametres({ ...VENUS, nuages: null }, [6378.137, 6378.137, 6356.752]);   // sans nuages, aplatie
  assert.deepEqual(terre.reference, [6378.137, 6378.137, 6356.752]);     // la référence est le sol, avec son aplatissement
  assert.equal(terre.haut, 6478.137);                                     // le haut se compte depuis l'équateur
});

test('au zoom, l’atmosphère de Vénus devient translucide sans disparaître ; les autres restent entières', () => {   // EF-405
  assert.equal(opaciteAuZoom(VENUS.translucide, 20_000), 1);              // de loin, entière
  assert.equal(opaciteAuZoom(VENUS.translucide, 6000), 1);                // au début du fondu
  assert.ok(Math.abs(opaciteAuZoom(VENUS.translucide, 1500) - 0.3) < 1e-12);   // de près, à 30 %
  assert.ok(Math.abs(opaciteAuZoom(VENUS.translucide, 10) - 0.3) < 1e-12);     // jusqu'au sol, sans s'effacer
  const milieu = opaciteAuZoom(VENUS.translucide, 3750);                  // à mi-chemin
  assert.ok(milieu > 0.3 && milieu < 1);                                  // entre les deux
  assert.equal(opaciteAuZoom(null, 10), 1);                               // la Terre et Mars : entières
});

test('la lumière de l’atmosphère vient du Soleil, ou de la caméra quand l’ombre est retirée', () => {   // 6.5, ENF-22
  assert.deepEqual(eclairage([1, 0, 0], [0, 1, 0], 1), [1, 0, 0]);       // ombre entière : le Soleil
  assert.deepEqual(eclairage([1, 0, 0], [0, 1, 0], 0), [0, 1, 0]);       // ombre retirée : le Soleil de face
  const milieu = eclairage([1, 0, 0], [0, 1, 0], 0.5);                    // à mi-fondu
  assert.ok(Math.abs(Math.hypot(...milieu) - 1) < 1e-12 && milieu[0] > 0 && milieu[1] > 0);   // vecteur unité, entre les deux
  assert.deepEqual(eclairage([1, 0, 0], [-1, 0, 0], 0.5), [-1, 0, 0]);   // directions opposées à mi-fondu : la caméra
});
