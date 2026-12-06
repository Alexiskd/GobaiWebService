import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { adoucir, adresseDuBord, adresseDuPaquet } from './bord.ts';      // fonctions testées

/** Image d'essai de 8 × 8 pixels : chaque colonne reçoit la couleur donnée, opaque. */
function image(colonnes: number[]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(8 * 8 * 4);                          // rouge, vert, bleu et opacité à la suite
  for (let p = 0; p < 64; p++) data.set([colonnes[p % 8], colonnes[p % 8], colonnes[p % 8], 255], 4 * p);   // gris de la colonne
  return data;                                                            // image prête
}

/** Opacités d'une ligne de l'image. */
function opacites(data: Uint8ClampedArray, ligne: number): number[] {
  return Array.from({ length: 8 }, (_, x) => data[4 * (ligne * 8 + x) + 3]);   // quatrième valeur de chaque pixel
}

test('l’adresse du bord porte le cadre de la tuile en mètres Web Mercator, élargi de la bande de garde', () => {   // images du bord
  const gabarit = 'https://essai/wms?BBOX={ouest},{sud},{est},{nord}&WIDTH={cote}&HEIGHT={cote}';   // gabarit d'essai
  assert.equal(adresseDuBord(gabarit, 0, 0, 0, 0), 'https://essai/wms?BBOX=-20037508.342789244,-20037508.342789244,20037508.342789244,20037508.342789244&WIDTH=256&HEIGHT=256');   // le monde, sans garde
  const [ouest, , est] = (/BBOX=([^&]+)/.exec(adresseDuBord(gabarit, 1, 1, 1, 32))?.[1] ?? '').split(',').map(Number);   // quart sud-est, garde de 32 pixels
  assert.ok(Math.abs(ouest + 20_037_508.34 / 8) < 0.01 && Math.abs(est - 20_037_508.34 * 9 / 8) < 0.01, `${ouest} ${est}`);   // un huitième de tuile de chaque côté
  assert.match(adresseDuBord(gabarit, 1, 1, 1, 32), /WIDTH=320&HEIGHT=320$/);   // 256 pixels et deux bandes de garde
});

test('le blanc et sa frange claire deviennent transparents ; le reste de la photo reste entier', () => {   // absence de donnée
  const data = image([255, 255, 230, 120, 120, 120, 120, 120]);           // blanc, frange claire, photo
  adoucir(data, 8, 0);                                                    // sans fondu
  assert.deepEqual(opacites(data, 3), [0, 0, 0, 255, 255, 255, 255, 255]);   // la frange rejoint le vide
});

test('la photo monte en fondu à partir du vide ; un pixel transparent compte comme vide', () => {   // bord des photos adouci (EF-308)
  const data = image([255, 90, 90, 90, 90, 90, 90, 90]);                  // une colonne vide, puis la photo
  for (let y = 0; y < 8; y++) data[4 * (y * 8 + 7) + 3] = 0;              // dernière colonne transparente
  adoucir(data, 8, 4);                                                    // fondu de 4 pixels
  assert.deepEqual(opacites(data, 2), [0, 64, 128, 191, 191, 128, 64, 0]);   // le fondu monte depuis chaque vide
});

test('une petite tache blanche au milieu des photos reste une photo', () => {   // un toit blanc n'est pas un trou
  const data = image([90, 90, 90, 90, 90, 90, 90, 90]);                   // photo grise
  for (const p of [27, 28, 35, 36]) data.set([255, 255, 255, 255], 4 * p); // tache blanche de 2 × 2 pixels, loin du bord
  adoucir(data, 8, 4);                                                    // fondu de 4 pixels
  assert.deepEqual([27, 28, 35, 36, 0, 63].map((p) => data[4 * p + 3]), [255, 255, 255, 255, 255, 255]);   // rien ne devient transparent
});

test('l’adresse d’une tuile d’un paquet porte son niveau, sa colonne et sa rangée', () => {   // EF-313
  assert.equal(adresseDuPaquet({ tuiles: '/api/v1/cartes/paquets/lroc-wac/{z}/{x}/{y}', dernier: 3 }, 5, 1, 2), '/api/v1/cartes/paquets/lroc-wac/2/5/1');   // niveau 2, colonne 5, rangée 1
});
