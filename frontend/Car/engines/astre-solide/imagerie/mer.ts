import type { Mer } from '@contrat/cartes';                                // lecture servie d'une source de la carte marine

/** Profondeur sous laquelle la carte marine commence à couvrir la photo, en m : plus haut, les hauts-fonds et la côte restent à l'imagerie. */
const HAUTS_FONDS = -40;

/** Profondeur sous laquelle la carte marine couvre entièrement la photo, en m. */
const LARGE = -80;

/** Exagération du relief du fond pour son ombrage : le fond des océans est trop plat pour se voir à l'échelle réelle. */
const EXAGERATION = 10;

/** Part de l'ombrage dans la couleur, sur les pentes douces : 0 la laisse plate. */
const OMBRAGE = 0.7;

/** Écart le plus grand de l'ombrage, sur les pentes raides : la couleur reste entre 55 % et 145 % de la rampe, jamais noire. */
const PLAFOND = 0.45;

/** Distance au-delà de laquelle une couleur n'est pas sur la palette de la mer du service : c'est la terre, en unités de couleur (0 à 255). */
const HORS_PALETTE = 12;

/** Lumière de l'ombrage, venue du nord-ouest à 45° au-dessus de l'horizon, dans le repère de l'image (x vers l'est, y vers le sud, z vers le haut). */
const LUMIERE = [-0.5, -0.5, Math.SQRT1_2] as const;

/** Écart toléré entre une bande et la valeur que lui donne la profondeur lue, arrondis compris (0 à 255). */
const ACCORD = 2;

/**
 * Profondeurs lues sur une image aux bandes étirées (ETOPO 2022 par la NOAA) : chaque bande va de 0, à sa profondeur et au-delà,
 * à 255, au niveau de la mer. La bande la plus fine qui n'est pas au plancher donne la profondeur ; les bandes plus larges doivent
 * s'y accorder, sinon l'image n'est pas une image de profondeurs (message d'erreur, réponse inattendue) et le pixel est une absence
 * de donnée (NaN), comme un pixel transparent. Au-dessus du niveau de la mer, la profondeur vaut 0 : c'est la terre.
 */
export function profondeursEtirees(pixels: Uint8ClampedArray, etirements: readonly number[], sortie: Float32Array): void {
  for (let p = 0, o = 0; p < sortie.length; p++, o += 4) {   // chaque pixel
    if (pixels[o + 3] === 0) { sortie[p] = Number.NaN; continue; }   // absence de donnée
    let bande = etirements.length - 1;                                    // de la plus fine…
    while (bande > 0 && pixels[o + bande] === 0) bande--;                // …à la première qui n'est pas au plancher
    const profondeur = ((pixels[o + bande] - 255) * etirements[bande]) / 255;   // valeur ramenée en mètres, négative en mer
    let accord = true;                                                    // les bandes plus larges disent la même chose
    for (let large = 0; large < bande; large++) accord &&= Math.abs(pixels[o + large] - (255 + (255 * profondeur) / etirements[large])) <= ACCORD;   // valeur attendue de chaque bande plus large
    sortie[p] = accord ? profondeur : Number.NaN;                         // profondeur, ou absence de donnée
  }
}

/** Point de la palette le plus proche d'une couleur : profondeur interpolée sur le segment le plus proche, et distance à la palette. */
export function lirePalette(palette: Mer['palette'], r: number, g: number, b: number): { profondeur: number; distance: number } {
  let meilleur = { profondeur: palette[0][3], distance: Infinity };      // rien encore
  for (let i = 0; i + 1 < palette.length; i++) {   // chaque segment de la palette
    const [r0, g0, b0, p0] = palette[i];                                  // palier le plus profond du segment
    const [r1, g1, b1, p1] = palette[i + 1];                              // palier suivant
    const [dr, dg, db] = [r1 - r0, g1 - g0, b1 - b0];                     // direction du segment
    const longueur = dr * dr + dg * dg + db * db;                         // carré de sa longueur
    const t = longueur > 0 ? Math.min(1, Math.max(0, ((r - r0) * dr + (g - g0) * dg + (b - b0) * db) / longueur)) : 0;   // place du projeté sur le segment
    const distance = Math.hypot(r - r0 - t * dr, g - g0 - t * dg, b - b0 - t * db);   // écart de la couleur au segment
    if (distance < meilleur.distance) meilleur = { profondeur: p0 + t * (p1 - p0), distance };   // segment le plus proche
  }
  return meilleur;                                                        // profondeur lue
}

/** Profondeurs lues sur la palette d'une source (GEBCO) : chaque couleur est cherchée une fois, puis gardée ; hors palette, c'est la terre (0). */
export function profondeursPalette(pixels: Uint8ClampedArray, palette: Mer['palette'], sortie: Float32Array, memoire: Map<number, number>): void {
  for (let p = 0, o = 0; p < sortie.length; p++, o += 4) {   // chaque pixel
    if (pixels[o + 3] === 0) { sortie[p] = Number.NaN; continue; }   // absence de donnée
    const cle = (pixels[o] << 16) | (pixels[o + 1] << 8) | pixels[o + 2];   // couleur en un entier
    let profondeur = memoire.get(cle);                                    // déjà lue ?
    if (profondeur === undefined) {   // couleur nouvelle
      const lu = lirePalette(palette, pixels[o], pixels[o + 1], pixels[o + 2]);   // cherchée sur la palette
      profondeur = lu.distance > HORS_PALETTE ? 0 : lu.profondeur;        // la terre est hors de la palette de la mer
      memoire.set(cle, profondeur);                                       // gardée pour les pixels suivants
    }
    sortie[p] = profondeur;                                               // profondeur du pixel
  }
}

/** Couleur de la rampe à une profondeur : interpolée entre ses paliers, bornée à ses deux bouts. */
export function couleurRampe(rampe: Mer['rampe'], profondeur: number): [number, number, number] {
  if (profondeur <= rampe[0][0]) return [rampe[0][1], rampe[0][2], rampe[0][3]];   // plus profond que la rampe
  for (let i = 1; i < rampe.length; i++) {   // chaque palier, du plus profond au moins profond
    const [p1, r1, g1, b1] = rampe[i];                                    // palier atteint
    if (profondeur > p1) continue;                                        // plus haut encore
    const [p0, r0, g0, b0] = rampe[i - 1];                                // palier précédent
    const t = (profondeur - p0) / (p1 - p0);                              // place entre les deux
    return [r0 + t * (r1 - r0), g0 + t * (g1 - g0), b0 + t * (b1 - b0)];  // couleur interpolée
  }
  const dernier = rampe[rampe.length - 1];                                // au-dessus du dernier palier
  return [dernier[1], dernier[2], dernier[3]];                            // sa couleur
}

/** Vrai si une profondeur au moins est assez basse pour que la carte marine s'y peigne : sinon la tuile reste entière à l'imagerie. */
export function aDeLaMer(profondeurs: Float32Array): boolean {
  for (let p = 0; p < profondeurs.length; p++) if (profondeurs[p] < HAUTS_FONDS) return true;   // un pixel du large suffit
  return false;                                                           // terre, côte ou hauts-fonds seulement
}

/** Passage en douceur de 0 à 1 entre deux bornes. */
function douceur(debut: number, fin: number, valeur: number): number {
  const t = Math.min(1, Math.max(0, (valeur - debut) / (fin - debut)));   // part parcourue
  return t * t * (3 - 2 * t);                                             // départ et arrivée en douceur
}

/** Rayon du lissage du fond, en pixels : les marches des données (les couleurs de GEBCO, les bandes de la NOAA) ne se voient pas dans l'ombrage. */
const RAYON = 2;

/**
 * Fond lissé : l'altitude du fond, la terre ramenée au niveau de la mer, moyennée sur un carré de 2 × RAYON + 1 pixels de côté.
 * Les absences de donnée restent hors de la moyenne : au bord du monde, l'image n'a pas de bande de garde, et un fond mis à zéro
 * y dresserait une falaise au bord de la tuile, un trait sombre sur la mer.
 */
function lisser(profondeurs: Float32Array, cote: number): Float32Array {
  const sommes = new Float32Array(profondeurs.length);                    // altitudes additionnées le long des rangées
  const comptes = new Uint8Array(profondeurs.length);                     // pixels connus additionnés le long des rangées
  for (let y = 0; y < cote; y++) {   // chaque rangée
    for (let x = RAYON; x < cote - RAYON; x++) {   // chaque pixel assez loin du bord
      let somme = 0;                                                      // altitudes additionnées
      let compte = 0;                                                     // pixels connus
      for (let i = -RAYON; i <= RAYON; i++) {   // voisins de la rangée
        const profondeur = profondeurs[y * cote + x + i];                 // profondeur lue
        if (Number.isNaN(profondeur)) continue;                           // absence de donnée : hors de la moyenne
        somme += Math.min(0, profondeur);                                 // la terre au niveau de la mer
        compte++;                                                         // un pixel connu de plus
      }
      sommes[y * cote + x] = somme;                                       // somme de la rangée
      comptes[y * cote + x] = compte;                                     // et son nombre de pixels connus
    }
  }
  const lisse = new Float32Array(profondeurs.length);                     // moyenne sur le carré
  for (let y = RAYON; y < cote - RAYON; y++) {   // chaque rangée assez loin du bord
    for (let x = 0; x < cote; x++) {   // chaque pixel
      let somme = 0;                                                      // altitudes additionnées
      let compte = 0;                                                     // pixels connus
      for (let j = -RAYON; j <= RAYON; j++) {   // rangées voisines
        somme += sommes[(y + j) * cote + x];                              // leurs altitudes
        compte += comptes[(y + j) * cote + x];                            // leurs pixels connus
      }
      lisse[y * cote + x] = compte > 0 ? somme / compte : 0;              // moyenne des pixels connus ; sans aucun, le niveau de la mer
    }
  }
  return lisse;                                                           // fond lissé ; le bord de l'image reste à zéro, dans la bande de garde
}

/**
 * Peint la carte marine d'une tuile (EF-304, EF-305) : la couleur de la rampe à chaque profondeur, ombrée par le relief du fond
 * (lumière du nord-ouest, relief exagéré), et une opacité qui laisse la terre et les hauts-fonds à l'imagerie. Les profondeurs
 * couvrent la tuile et sa bande de garde : l'ombrage d'un pixel du bord voit ses voisins, et deux tuiles voisines s'accordent.
 * La pente se calcule en mètres : la taille d'un pixel est donnée à la latitude de la tuile.
 */
export function peindre(profondeurs: Float32Array, terre: Uint8Array, cote: number, garde: number, metresParPixel: number, rampe: Mer['rampe'], sortie: Uint8ClampedArray): void {
  const taille = cote - 2 * garde;                                        // côté de la tuile, sans sa bande de garde
  const lisse = lisser(profondeurs, cote);                                // fond lissé, pour l'ombrage
  const pas = (2 * metresParPixel) / EXAGERATION;                         // distance entre les deux voisins d'un pixel, relief exagéré
  for (let y = 0; y < taille; y++) {   // chaque rangée de la tuile
    for (let x = 0; x < taille; x++) {   // chaque pixel de la rangée
      const p = (y + garde) * cote + x + garde;                           // pixel dans l'image élargie
      const o = (y * taille + x) * 4;                                     // pixel dans la tuile
      const profondeur = profondeurs[p];                                  // profondeur lue
      const opacite = Number.isNaN(profondeur) || terre[p] ? 0 : douceur(HAUTS_FONDS, LARGE, profondeur);   // la terre et les hauts-fonds restent à l'imagerie
      if (opacite === 0) { sortie[o + 3] = 0; continue; }                // rien à peindre
      const nx = -(lisse[p + 1] - lisse[p - 1]) / pas;                    // normale du fond, vers l'est
      const ny = -(lisse[p + cote] - lisse[p - cote]) / pas;              // vers le sud
      const eclairage = (nx * LUMIERE[0] + ny * LUMIERE[1] + LUMIERE[2]) / Math.hypot(nx, ny, 1);   // cosinus entre la normale et la lumière
      const facteur = 1 + PLAFOND * Math.tanh((OMBRAGE / PLAFOND) * (eclairage / LUMIERE[2] - 1));   // 1 sur un fond plat ; les pentes raides ne virent jamais au noir
      const [r, g, b] = couleurRampe(rampe, profondeur);                  // couleur de la profondeur
      sortie[o] = r * facteur;                                            // rouge ombré
      sortie[o + 1] = g * facteur;                                        // vert ombré
      sortie[o + 2] = b * facteur;                                        // bleu ombré
      sortie[o + 3] = opacite * 255;                                      // opacité
    }
  }
}
