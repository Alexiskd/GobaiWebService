/**
 * Modèle 3D des rames, à taille réelle.
 *
 * Avant : une seule boîte droite de la longueur de la rame (jusqu'à 224 m), qui sortait des voies dans chaque courbe.
 * Maintenant : une rame = ses voitures, chacune posée et orientée à sa place sur la voie (elles suivent les courbes),
 * avec caisse, bandeau de vitres (deux pour les rames à deux niveaux), portes, bande de livrée à la couleur de la
 * ligne, toit, bogies, et cabines de conduite aux deux bouts.
 *
 * Gabarits : matériels en service par ligne, valeurs arrondies (m). Longueur = nombre de voitures × longueur d'une
 * voiture ; largeur de caisse ; hauteur du rail au toit. Composition la plus courante (rames doubles en heure de
 * pointe sur le RER).
 */

/** Matériels roulants (m) : voitures, longueur d'une voiture, largeur, hauteur, plancher, deux niveaux, portes par face. */
export const ROLLING_STOCK = Object.freeze({
  // Métro sur fer (MF01 : lignes 2, 5, 9 ; MF67/MF77/MF88 ailleurs) : 5 voitures de 15,1 m.
  MF: { name: 'MF01 / MF77', cars: 5, car: 15.1, width: 2.45, height: 3.47, floor: 0.95, decks: 1, doors: 4 },
  // Métro sur pneus (MP05 / MP89 : lignes 1 et 4) : 6 voitures de 15 m.
  MP6: { name: 'MP05 / MP89', cars: 6, car: 15.0, width: 2.45, height: 3.48, floor: 1.0, decks: 1, doors: 4 },
  // MP14 (ligne 14) : 8 voitures de 15 m (120 m).
  MP14: { name: 'MP14', cars: 8, car: 15.0, width: 2.45, height: 3.48, floor: 1.0, decks: 1, doors: 4 },
  // MP14 (ligne 11) : 5 voitures.
  MP14_5: { name: 'MP14 (5 voitures)', cars: 5, car: 15.0, width: 2.45, height: 3.48, floor: 1.0, decks: 1, doors: 4 },
  // Navettes 3bis et 7bis : 3 voitures.
  NAVETTE: { name: 'MF67 / MF88 (3 voitures)', cars: 3, car: 15.1, width: 2.45, height: 3.47, floor: 0.95, decks: 1, doors: 4 },
  // RER A (MI09, deux niveaux) : 2 éléments de 5 voitures de 22 m.
  MI09: { name: 'MI09', cars: 10, car: 22.0, width: 2.81, height: 4.32, floor: 0.6, decks: 2, doors: 3 },
  // RER B (MI79 / MI84, un niveau) : 2 éléments de 4 voitures de 26 m.
  MI79: { name: 'MI79 / MI84', cars: 8, car: 26.0, width: 2.80, height: 4.05, floor: 1.15, decks: 1, doors: 4 },
  // RER C, D, ligne U (Z 20500 « Z2N », deux niveaux) : 2 éléments de 4 voitures de 26 m.
  Z2N: { name: 'Z 20500 (Z2N)', cars: 8, car: 26.0, width: 2.86, height: 4.32, floor: 0.6, decks: 2, doors: 2 },
  // RER E (MI2N Eole, deux niveaux) : 2 éléments de 5 voitures de 22,4 m.
  MI2N: { name: 'MI2N', cars: 10, car: 22.4, width: 2.81, height: 4.32, floor: 0.6, decks: 2, doors: 3 },
  // Transilien H, J, K, L, P (Z 50000 « Francilien », un niveau) : 8 voitures articulées, 112,5 m.
  Z50000: { name: 'Z 50000 (Francilien)', cars: 8, car: 14.06, width: 3.06, height: 3.85, floor: 0.95, decks: 1, doors: 2 },
  // Transilien N et R (Z 57000 « Regio 2N », deux niveaux) : 6 voitures, ≈ 110 m.
  REGIO2N: { name: 'Z 57000 (Regio 2N)', cars: 6, car: 18.3, width: 3.05, height: 4.32, floor: 0.6, decks: 2, doors: 2 },
});

/** Matériel d'une ligne (identifiants : « 4 », « 3bis », « rer-b », « tn-j »). */
export function stockOf(line) {
  const id = String(line).toLowerCase();
  if (id.startsWith('rer-')) return ({ 'rer-a': ROLLING_STOCK.MI09, 'rer-b': ROLLING_STOCK.MI79, 'rer-e': ROLLING_STOCK.MI2N })[id] ?? ROLLING_STOCK.Z2N;
  if (id.startsWith('tn-')) return ({ 'tn-n': ROLLING_STOCK.REGIO2N, 'tn-r': ROLLING_STOCK.REGIO2N, 'tn-u': ROLLING_STOCK.Z2N })[id] ?? ROLLING_STOCK.Z50000;
  if (id === '14') return ROLLING_STOCK.MP14;
  if (id === '1' || id === '4') return ROLLING_STOCK.MP6;
  if (id === '11') return ROLLING_STOCK.MP14_5;
  if (id.endsWith('bis')) return ROLLING_STOCK.NAVETTE;
  return ROLLING_STOCK.MF;
}

/** Gabarit d'une rame (m) : longueur totale, largeur, hauteur, nombre et longueur des voitures. */
export function trainSize(line) {
  const s = stockOf(line);
  return { length: Math.round(s.cars * s.car * 10) / 10, width: s.width, height: s.height, cars: s.cars, carLength: s.car, stock: s.name };
}

/** Couleurs fixes du modèle (la caisse est claire, la livrée prend la couleur de la ligne). */
export const TRAIN_COLORS = Object.freeze({
  body: '#E9EDF1', glass: '#16202C', roof: '#8E98A3', bogie: '#23272E', door: '#56616D', front: '#F4F6F8',
});

/** Jeu entre deux voitures (m). */
const GAP_M = 0.6;

/**
 * Pièces d'une voiture, dans son repère : X le long de la voie (avant de la rame vers +X), Y vers la gauche, Z vers le
 * haut, origine au milieu de la voiture au niveau du rail. Chaque pièce : { size: [x, y, z], at: [x, y, z], color }
 * (centre de la boîte ; `color` : clé de TRAIN_COLORS ou 'line').
 *
 * @param {object} s   matériel (ROLLING_STOCK)
 * @param {'head'|'mid'|'tail'} role  voiture de tête (cabine à l'avant), du milieu, de queue (cabine à l'arrière)
 */
export function carParts(s, role = 'mid') {
  const L = s.car - GAP_M, W = s.width, H = s.height, F = s.floor;
  const parts = [];
  const box = (sx, sy, sz, x, y, z, color) => parts.push({ size: [sx, sy, sz], at: [x, y, z], color });
  const roofH = 0.28;
  const bodyTop = H - roofH;
  // Bogies (deux par voiture), sous la caisse.
  const bogieX = L / 2 - Math.min(3, L * 0.18);
  for (const x of [-bogieX, bogieX]) box(2.6, W * 0.78, F * 0.85, x, 0, (F * 0.85) / 2, 'bogie');
  // Caisse.
  box(L, W, bodyTop - F, 0, 0, (F + bodyTop) / 2, 'body');
  // Toit, plus étroit.
  box(L - 0.6, W - 0.45, roofH, 0, 0, bodyTop + roofH / 2, 'roof');
  // Bandeaux de vitres (un par niveau) et bande de livrée sous le plus bas.
  const deckH = (bodyTop - F) / s.decks;
  const winH = Math.min(1.0, deckH * 0.5);
  const winZ = [];
  for (let d = 0; d < s.decks; d++) winZ.push(F + deckH * d + deckH * 0.58);
  for (const z of winZ) box(L - 1.2, W + 0.04, winH, 0, 0, z, 'glass');
  const stripeH = 0.32;
  box(L - 0.2, W + 0.05, stripeH, 0, 0, winZ[0] - winH / 2 - stripeH / 2 - 0.08, 'line');
  // Portes, réparties sur chaque face, du plancher au haut du bandeau de vitres du premier niveau.
  const doorW = s.decks === 2 ? 1.95 : 1.4, doorTop = Math.min(bodyTop - 0.15, winZ[0] + winH / 2 + 0.1);
  const doorH = doorTop - (F + 0.05);
  for (let i = 0; i < s.doors; i++) {
    const x = -L / 2 + (L * (i + 0.5)) / s.doors;
    for (const side of [1, -1]) box(doorW, 0.06, doorH, x, side * (W / 2 + 0.05), F + 0.05 + doorH / 2, 'door');
  }
  // Cabines de conduite : face avant claire, pare-brise sombre, bas à la couleur de la ligne.
  for (const [isCab, sign] of [[role === 'head', 1], [role === 'tail', -1]]) {
    if (!isCab) continue;
    const x = sign * (L / 2 + 0.06);
    box(0.12, W - 0.1, bodyTop - F, x, 0, (F + bodyTop) / 2, 'front');
    box(0.16, W - 0.5, Math.min(1.1, (bodyTop - F) * 0.32), x, 0, bodyTop - 0.75, 'glass');
    box(0.16, W - 0.3, 0.45, x, 0, F + 0.45, 'line');
  }
  return parts;
}

/**
 * Position de chaque voiture le long de la voie : km du milieu de la voiture `i` (0 = tête) quand l'avant de la rame
 * est au km `headKm` (la rame avance vers les km croissants).
 */
export function carKm(headKm, i, s) {
  return headKm - ((i + 0.5) * s.car) / 1000;
}
