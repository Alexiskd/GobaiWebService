import assert from 'node:assert/strict';                                    // assertions strictes de Node
import { test } from 'node:test';                                           // lanceur de tests de Node
import { altitude, altitudesTerrarium, carreau, echantillonner, TAILLE, tuilesDuCarreau } from './terrarium.ts';   // fonctions testées

/** Tuile d'essai : l'altitude de chaque pixel est donnée par sa place dans le monde (colonne gx, rangée gy). */
function tuileDe(tx: number, ty: number, valeur: (gx: number, gy: number) => number): Int16Array {
  const tuile = new Int16Array(TAILLE * TAILLE);                            // une altitude par pixel
  for (let py = 0; py < TAILLE; py++) for (let px = 0; px < TAILLE; px++) tuile[py * TAILLE + px] = valeur(tx * TAILLE + px, ty * TAILLE + py);   // pixel par pixel
  return tuile;                                                             // tuile prête
}

test('les couleurs Terrarium donnent l’altitude, au mètre près une fois décodées', () => {   // EF-307
  assert.equal(altitude(128, 0, 0), 0);                                     // niveau de la mer
  assert.equal(altitude(128, 100, 128), 100.5);                             // 100,5 m
  assert.equal(altitude(146, 198, 0), 4806);                                // le mont Blanc
  const sortie = new Int16Array(2);                                         // deux pixels décodés
  altitudesTerrarium(new Uint8ClampedArray([128, 100, 192, 255, 126, 98, 0, 255]), sortie);   // 100,75 m, puis la mer Morte
  assert.deepEqual([...sortie], [101, -414]);                               // arrondies au mètre
});

test('les carreaux de la grille géographique se calent sur une colonne de tuiles Web Mercator', () => {   // EF-307
  assert.deepEqual(carreau(0, 0, 0), [-180, -90, 0, 90]);                  // moitié ouest du monde
  assert.deepEqual(carreau(3, 0, 1), [90, 0, 180, 90]);                    // quart nord-est
  const [x0, x1, y0, y1] = tuilesDuCarreau(carreau(5, 3, 3), 4);           // carreau de 22,5°, de l'équateur vers le nord, tuiles du niveau 4
  assert.deepEqual([x0, x1], [5, 5]);                                       // une seule colonne, la même
  assert.deepEqual([y0, y1], [6, 7]);                                       // la rangée de l'équateur, qui monte à 21,95°, et le bas de la suivante
  const [, , n0, n1] = tuilesDuCarreau(carreau(5, 1, 3), 4);               // de 45° à 67,5° de latitude
  assert.ok(n1 - n0 >= 1, `${n0} ${n1}`);                                   // la projection l'étire sur plusieurs rangées
  const [, , p0, p1] = tuilesDuCarreau(carreau(0, 0, 1), 2);               // carreau du pôle Nord
  assert.deepEqual([p0, p1], [0, 1]);                                       // borné au bord du monde, sans rangée négative
});

test('les altitudes d’un carreau se lisent en bilinéaire entre les centres des pixels', () => {   // EF-307, EF-1204 : le relief réel
  const cadre = carreau(5, 3, 3);                                           // carreau au nord de l'équateur
  const [x0, x1, y0, y1] = tuilesDuCarreau(cadre, 4);                       // ses tuiles
  const tuiles = new Map<number, Int16Array>();                             // altitude = colonne du pixel dans le monde
  for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) tuiles.set(tx * 16 + ty, tuileDe(tx, ty, (gx) => gx));   // pente régulière vers l'est
  const cote = 9;                                                           // 9 × 9 points
  const sortie = new Float32Array(cote * cote);                             // altitudes lues
  echantillonner(cadre, 4, cote, (tx, ty) => tuiles.get(tx * 16 + ty) ?? null, null, sortie);   // lecture
  const monde = TAILLE * 16;                                                // pixels du monde au niveau 4
  for (let i = 1; i < cote - 1; i++) {   // chaque point loin du bord
    const attendu = ((cadre[0] + (i * (cadre[2] - cadre[0])) / (cote - 1) + 180) / 360) * monde - 0.5;   // colonne du point, entre les centres
    assert.ok(Math.abs(sortie[4 * cote + i] - attendu) < 1e-3, `${i} : ${sortie[4 * cote + i]} au lieu de ${attendu}`);   // exacte
  }
});

test('la mer reste au niveau zéro sous le plancher ; une tuile absente compte pour la mer', () => {   // la carte marine montre le fond
  const cadre = carreau(5, 3, 3);                                           // carreau au nord de l'équateur
  const fond = tuileDe(5, 7, () => -3000);                                  // océan profond
  const sortie = new Float32Array(4);                                       // 2 × 2 points
  echantillonner(cadre, 4, 2, () => fond, 0, sortie);                       // plancher au niveau de la mer
  assert.deepEqual([...sortie], [0, 0, 0, 0]);                              // posée à zéro
  echantillonner(cadre, 4, 2, () => fond, null, sortie);                    // sans plancher
  assert.deepEqual([...sortie], [-3000, -3000, -3000, -3000]);              // fond réel
  echantillonner(cadre, 4, 2, () => null, null, sortie);                    // tuile perdue
  assert.deepEqual([...sortie], [0, 0, 0, 0]);                              // lisse
});
