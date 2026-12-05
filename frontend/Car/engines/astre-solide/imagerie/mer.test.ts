import assert from 'node:assert/strict';                                    // assertions strictes de Node
import { test } from 'node:test';                                           // lanceur de tests de Node
import type { Mer } from '@contrat/cartes';                                 // lecture servie
import { aDeLaMer, couleurRampe, lirePalette, peindre, profondeursEtirees, profondeursPalette } from './mer.ts';   // fonctions testées

/** Bandes de la NOAA : océan, talus, plateau. */
const ETIREMENTS = [11_000, 2_000, 255];

/** Palette de GEBCO, telle que le serveur la sert. */
const PALETTE: Mer['palette'] = [[0, 10, 59, -7000], [0, 43, 99, -6000], [16, 70, 136, -5000], [23, 92, 171, -4000], [23, 132, 196, -3000], [22, 170, 214, -2000], [53, 197, 229, -1000], [86, 226, 247, -500], [136, 241, 236, -200], [185, 255, 237, -100], [219, 255, 237, 0]];

/** Rampe d'essai : du noir au fond à un bleu au niveau de la mer. */
const RAMPE: Mer['rampe'] = [[-4000, 0, 0, 0], [0, 40, 80, 160]];

/** Pixels de la NOAA pour une profondeur : chaque bande étirée, arrondie comme le service. */
function pixelNoaa(profondeur: number): number[] {
  return [...ETIREMENTS.map((largeur) => Math.round(Math.min(255, Math.max(0, 255 + (255 * profondeur) / largeur)))), 255];   // trois bandes, opaque
}

test('la profondeur se lit sur la bande la plus fine qui n’est pas au plancher ; la terre vaut 0', () => {   // EF-305
  const profondeurs = [-5000, -1500, -100, 0, 300];                         // océan, talus, plateau, rivage, terre
  const pixels = new Uint8ClampedArray([...profondeurs.flatMap(pixelNoaa), 253, 253, 253, 0]);   // et un pixel transparent : absence de donnée
  const sortie = new Float32Array(6);                                       // profondeurs lues
  profondeursEtirees(pixels, ETIREMENTS, sortie);                           // lecture
  assert.ok(Math.abs(sortie[0] + 5000) <= 11000 / 255);                    // océan : au pas de la bande la plus large
  assert.ok(Math.abs(sortie[1] + 1500) <= 2000 / 255);                     // talus : au pas de la bande du milieu
  assert.ok(Math.abs(sortie[2] + 100) <= 1);                               // plateau : au mètre près
  assert.deepEqual([sortie[3], sortie[4]], [0, 0]);                         // rivage et terre : au niveau de la mer
  assert.ok(Number.isNaN(sortie[5]));                                       // absence de donnée
});

test('une image dont les bandes ne s’accordent pas n’est pas lue comme une mer', () => {   // une réponse inattendue ne peint rien
  const sortie = new Float32Array(1);                                       // profondeur lue
  profondeursEtirees(new Uint8ClampedArray([40, 200, 90, 255]), ETIREMENTS, sortie);   // la tuile verte des tests, par exemple
  assert.ok(Number.isNaN(sortie[0]));                                       // absence de donnée
});

test('les couleurs de GEBCO se lisent sur sa palette ; la terre en est loin', () => {   // EF-305
  assert.equal(lirePalette(PALETTE, 23, 132, 196).profondeur, -3000);       // un palier
  assert.ok(Math.abs(lirePalette(PALETTE, 202, 255, 237).profondeur + 50) < 1);   // entre deux paliers, interpolée
  assert.ok(lirePalette(PALETTE, 51, 204, 102).distance > 50);              // vert des plaines : hors de la palette de la mer
  const memoire = new Map<number, number>();                                // couleurs déjà lues
  const sortie = new Float32Array(3);                                       // profondeurs lues
  profondeursPalette(new Uint8ClampedArray([86, 226, 247, 255, 51, 204, 102, 255, 86, 226, 247, 255]), PALETTE, sortie, memoire);   // mer, terre, même mer
  assert.deepEqual([...sortie], [-500, 0, -500]);                           // la terre vaut 0
  assert.equal(memoire.size, 2);                                            // chaque couleur cherchée une fois
});

test('la rampe s’interpole entre ses paliers et se borne à ses deux bouts', () => {   // EF-304
  assert.deepEqual(couleurRampe(RAMPE, -2000), [20, 40, 80]);               // à mi-chemin
  assert.deepEqual(couleurRampe(RAMPE, -9000), [0, 0, 0]);                  // plus profond que la rampe
  assert.deepEqual(couleurRampe(RAMPE, 10), [40, 80, 160]);                 // au-dessus du dernier palier
});

test('la carte marine couvre le large, laisse la terre et les hauts-fonds à l’imagerie, et s’éclaire du nord-ouest', () => {   // EF-305
  const cote = 11;                                                          // tuile de 5 pixels, bande de garde de 3 : le lissage et les voisins y tiennent
  const plat = (profondeur: number) => new Float32Array(cote * cote).fill(profondeur);   // fond plat
  const sortie = new Uint8ClampedArray(5 * 5 * 4);                          // pixels peints
  peindre(plat(-2000), new Uint8Array(cote * cote), cote, 3, 1000, RAMPE, sortie);   // fond plat à 2 000 m
  assert.deepEqual([...sortie.subarray(0, 4)], [20, 40, 80, 255]);          // couleur de la rampe, opaque
  peindre(plat(-20), new Uint8Array(cote * cote), cote, 3, 1000, RAMPE, sortie);   // haut-fond
  assert.equal(sortie[3], 0);                                               // l'imagerie montre le haut-fond
  peindre(plat(-2000), new Uint8Array(cote * cote).fill(1), cote, 3, 1000, RAMPE, sortie);   // sous le niveau de la mer, mais sur la terre d'un pays
  assert.equal(sortie[3], 0);                                               // rien n'est peint
  const pente = new Float32Array(cote * cote);                              // fond qui descend vers l'est
  for (let p = 0; p < pente.length; p++) pente[p] = -2000 - 300 * (p % cote);   // 300 m de plus par pixel
  peindre(pente, new Uint8Array(cote * cote), cote, 3, 1000, RAMPE, sortie);   // pente tournée vers l'est
  const versEst = sortie[2 * 5 * 4 + 2 * 4 + 2];                            // bleu du pixel central
  for (let p = 0; p < pente.length; p++) pente[p] = -2000 - 300 * (cote - 1 - (p % cote));   // fond qui descend vers l'ouest
  peindre(pente, new Uint8Array(cote * cote), cote, 3, 1000, RAMPE, sortie);   // pente tournée vers l'ouest, face à la lumière
  assert.ok(sortie[2 * 5 * 4 + 2 * 4 + 2] > versEst);                       // plus claire que la pente à l'ombre
});

test('au bord du monde, la bande de garde sans donnée n’ombre pas la tuile', () => {   // pas de trait sur l'antiméridien
  const cote = 11;                                                          // tuile de 5 pixels, bande de garde de 3
  const profondeurs = new Float32Array(cote * cote).fill(-2000);            // fond plat à 2 000 m
  for (let p = 0; p < profondeurs.length; p++) if (p % cote >= cote - 3) profondeurs[p] = Number.NaN;   // au-delà de 180°, rien
  const sortie = new Uint8ClampedArray(5 * 5 * 4);                          // pixels peints
  peindre(profondeurs, new Uint8Array(cote * cote), cote, 3, 1000, RAMPE, sortie);   // tuile au bord est du monde
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) assert.deepEqual([...sortie.subarray((y * 5 + x) * 4, (y * 5 + x) * 4 + 4)], [20, 40, 80, 255]);   // partout la couleur du fond plat
});

test('une tuile sans large reste entière à l’imagerie, sans rien tracer ni peindre', () => {   // fluidité sur les terres (ENF-01)
  assert.equal(aDeLaMer(new Float32Array([0, 0, -10, Number.NaN, -39])), false);   // terre, côte, absence de donnée, hauts-fonds
  assert.equal(aDeLaMer(new Float32Array([0, -41])), true);                // un pixel du large suffit
});
