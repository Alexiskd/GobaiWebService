/** Côté d'une tuile, en pixels. */
export const TAILLE = 256;

/**
 * Bande de garde autour d'une image du bord, en pixels : l'image demandée déborde de la tuile de cette largeur, pour que le fondu
 * au bord des photos voie les absences de donnée des tuiles voisines. Le fondu a la même largeur : deux tuiles voisines s'y accordent.
 */
export const GARDE = 24;

/** Valeur au-dessus de laquelle un pixel est le blanc d'une absence de donnée, sur ses trois couleurs (0 à 255). */
const BLANC = 250;

/** Opacité au-dessous de laquelle un pixel est une absence de donnée (0 à 255). */
const TRANSPARENT = 10;

/** Valeur au-dessus de laquelle un pixel clair, voisin d'une absence de donnée, en est la frange : le service l'a mêlé au blanc en rééchantillonnant. */
const CLAIR = 200;

/** Largeur de la frange retirée autour des absences de donnée, en pixels. */
const FRANGE = 2;

/** Circonférence de la projection Web Mercator (EPSG:3857), en mètres. */
const TOUR = 2 * Math.PI * 6_378_137;

/** Adresse de l'image du bord d'une tuile : son cadre en mètres Web Mercator, élargi de la bande de garde, et son côté en pixels. */
export function adresseDuBord(gabarit: string, x: number, y: number, niveau: number, garde: number): string {
  const cote = TOUR / 2 ** niveau;                                        // côté d'une tuile, en mètres
  const marge = (cote * garde) / TAILLE;                                  // bande de garde, en mètres
  const cadre = { ouest: x * cote - TOUR / 2 - marge, est: (x + 1) * cote - TOUR / 2 + marge, nord: TOUR / 2 - y * cote + marge, sud: TOUR / 2 - (y + 1) * cote - marge };   // cadre élargi
  return gabarit   // gabarit servi
    .replace('{ouest}', String(cadre.ouest))                              // bord ouest
    .replace('{sud}', String(cadre.sud))                                  // bord sud
    .replace('{est}', String(cadre.est))                                  // bord est
    .replace('{nord}', String(cadre.nord))                                // bord nord
    .replaceAll('{cote}', String(TAILLE + 2 * garde));                    // largeur et hauteur de l'image
}

/** Distance de chaque pixel à l'absence de donnée la plus proche, en pixels (chanfrein : un pas droit vaut 1, un pas en diagonale √2). */
function distances(vide: Uint8Array, cote: number): Float32Array {
  const d = new Float32Array(cote * cote);                                // distances
  for (let p = 0; p < d.length; p++) d[p] = vide[p] ? 0 : Infinity;       // nulle sur le vide, inconnue ailleurs
  for (let y = 0; y < cote; y++) {   // passe vers le bas
    for (let x = 0; x < cote; x++) {   // de gauche à droite
      const p = y * cote + x;                                             // pixel
      let m = d[p];                                                       // meilleure distance connue
      if (x > 0) m = Math.min(m, d[p - 1] + 1);                           // voisin de gauche
      if (y > 0) m = Math.min(m, d[p - cote] + 1, x > 0 ? d[p - cote - 1] + Math.SQRT2 : Infinity, x < cote - 1 ? d[p - cote + 1] + Math.SQRT2 : Infinity);   // voisins du dessus
      d[p] = m;                                                           // retenue
    }
  }
  for (let y = cote - 1; y >= 0; y--) {   // passe vers le haut
    for (let x = cote - 1; x >= 0; x--) {   // de droite à gauche
      const p = y * cote + x;                                             // pixel
      let m = d[p];                                                       // meilleure distance connue
      if (x < cote - 1) m = Math.min(m, d[p + 1] + 1);                    // voisin de droite
      if (y < cote - 1) m = Math.min(m, d[p + cote] + 1, x < cote - 1 ? d[p + cote + 1] + Math.SQRT2 : Infinity, x > 0 ? d[p + cote - 1] + Math.SQRT2 : Infinity);   // voisins du dessous
      d[p] = m;                                                           // retenue
    }
  }
  return d;                                                               // distances au vide
}

/**
 * Adoucit le bord des photos d'une image carrée (rouge, vert, bleu et opacité à la suite) : le blanc pur et le transparent marquent
 * l'absence de donnée, la frange de pixels clairs qui les borde s'y ajoute, puis l'opacité des photos monte en fondu sur la largeur
 * donnée, en pixels, à partir de ce vide. Sans largeur, le vide devient transparent, sans fondu.
 */
export function adoucir(data: Uint8ClampedArray, cote: number, fondu: number): void {
  const vide = new Uint8Array(cote * cote);                               // 1 pour un pixel sans donnée
  for (let p = 0; p < vide.length; p++) {   // chaque pixel
    const i = 4 * p;                                                      // place de son rouge
    if (data[i + 3] < TRANSPARENT || (data[i] >= BLANC && data[i + 1] >= BLANC && data[i + 2] >= BLANC)) vide[p] = 1;   // transparent ou blanc pur
  }
  for (let passe = 0; passe < FRANGE; passe++) {   // la frange, un pixel de plus à chaque passe
    const avant = vide.slice();                                           // état de la passe précédente
    for (let p = 0; p < vide.length; p++) {   // chaque pixel
      if (avant[p] || Math.min(data[4 * p], data[4 * p + 1], data[4 * p + 2]) < CLAIR) continue;   // déjà vide, ou trop sombre pour être une frange
      const x = p % cote;                                                 // colonne du pixel
      if ((x > 0 && avant[p - 1]) || (x < cote - 1 && avant[p + 1]) || avant[p - cote] || avant[p + cote]) vide[p] = 1;   // touche le vide : frange
    }
  }
  const d = fondu > 0 ? distances(vide, cote) : null;                     // distances au vide, pour le fondu
  for (let p = 0; p < vide.length; p++) {   // chaque pixel
    if (vide[p]) data[4 * p + 3] = 0;                                     // vide : transparent
    else if (d && d[p] < fondu) data[4 * p + 3] = Math.round((data[4 * p + 3] * d[p]) / fondu);   // près du vide : en fondu
  }
}
