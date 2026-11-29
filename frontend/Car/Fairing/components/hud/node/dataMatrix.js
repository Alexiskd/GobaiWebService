// Encodeur Data Matrix ECC 200 (ISO/IEC 16022), sans dépendance : texte → grille de modules (true = noir).
// Encodage ASCII (paires de chiffres compactées, octets > 127 par « Upper Shift »), correction d'erreurs Reed-Solomon
// sur GF(256) (polynôme 0x12D), placement en « Utah » de l'annexe F. Symboles carrés de 10×10 à 48×48 : un seul bloc
// Reed-Solomon, jusqu'à 174 mots de données (environ 170 caractères d'adresse).

/** Symboles carrés : [côté, mots de données, mots de correction, régions par côté]. */
const SIZES = [
  [10, 3, 5, 1], [12, 5, 7, 1], [14, 8, 10, 1], [16, 12, 12, 1], [18, 18, 14, 1], [20, 22, 18, 1], [22, 30, 20, 1],
  [24, 36, 24, 1], [26, 44, 28, 1], [32, 62, 36, 2], [36, 86, 42, 2], [40, 114, 48, 2], [44, 144, 56, 2], [48, 174, 68, 2],
];

// Tables de GF(256) : exp[i] = α^i, log[α^i] = i.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x12d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Octets UTF-8 → mots de code ASCII de Data Matrix. */
export function encodeAscii(text) {
  const bytes = new TextEncoder().encode(String(text));
  const out = [];
  for (let i = 0; i < bytes.length; i++) {
    const c = bytes[i];
    const n = bytes[i + 1];
    if (c >= 48 && c <= 57 && n >= 48 && n <= 57) {
      out.push(130 + (c - 48) * 10 + (n - 48));
      i++;
    } else if (c < 128) out.push(c + 1);
    else out.push(235, c - 127);
  }
  return out;
}

/** Mots de correction Reed-Solomon de `data` (nombre : `n`). */
export function reedSolomon(data, n) {
  // Générateur g(x) = (x − α¹)(x − α²)…(x − αⁿ), coefficients du plus haut degré au terme constant.
  let g = [1];
  for (let i = 1; i <= n; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= mul(g[j], EXP[i]);
    }
    g = next;
  }
  // Division polynomiale : reste de data·xⁿ par g(x).
  const ecc = new Array(n).fill(0);
  for (const d of data) {
    const f = d ^ ecc[0];
    for (let j = 0; j < n - 1; j++) ecc[j] = ecc[j + 1] ^ mul(f, g[j + 1]);
    ecc[n - 1] = mul(f, g[n]);
  }
  return ecc;
}

/** Placement « Utah » (annexe F) : pour chaque case, 10 × numéro du mot (à partir de 1) + numéro du bit (1 = poids fort). */
function placement(nrow, ncol) {
  const a = new Int32Array(nrow * ncol);
  const mod = (row, col, chr, bit) => {
    if (row < 0) { row += nrow; col += 4 - ((nrow + 4) % 8); }
    if (col < 0) { col += ncol; row += 4 - ((ncol + 4) % 8); }
    a[row * ncol + col] = 10 * chr + bit;
  };
  const utah = (r, c, ch) => {
    mod(r - 2, c - 2, ch, 1); mod(r - 2, c - 1, ch, 2); mod(r - 1, c - 2, ch, 3); mod(r - 1, c - 1, ch, 4);
    mod(r - 1, c, ch, 5); mod(r, c - 2, ch, 6); mod(r, c - 1, ch, 7); mod(r, c, ch, 8);
  };
  const corner = (ch, cells) => cells.forEach(([r, c], i) => mod(r, c, ch, i + 1));
  let ch = 1;
  let row = 4;
  let col = 0;
  do {
    if (row === nrow && col === 0) corner(ch++, [[nrow - 1, 0], [nrow - 1, 1], [nrow - 1, 2], [0, ncol - 2], [0, ncol - 1], [1, ncol - 1], [2, ncol - 1], [3, ncol - 1]]);
    if (row === nrow - 2 && col === 0 && ncol % 4) corner(ch++, [[nrow - 3, 0], [nrow - 2, 0], [nrow - 1, 0], [0, ncol - 4], [0, ncol - 3], [0, ncol - 2], [0, ncol - 1], [1, ncol - 1]]);
    if (row === nrow - 2 && col === 0 && ncol % 8 === 4) corner(ch++, [[nrow - 3, 0], [nrow - 2, 0], [nrow - 1, 0], [0, ncol - 2], [0, ncol - 1], [1, ncol - 1], [2, ncol - 1], [3, ncol - 1]]);
    if (row === nrow + 4 && col === 2 && !(ncol % 8)) corner(ch++, [[nrow - 1, 0], [nrow - 1, ncol - 1], [0, ncol - 3], [0, ncol - 2], [0, ncol - 1], [1, ncol - 3], [1, ncol - 2], [1, ncol - 1]]);
    do {
      if (row < nrow && col >= 0 && !a[row * ncol + col]) utah(row, col, ch++);
      row -= 2; col += 2;
    } while (row >= 0 && col < ncol);
    row += 1; col += 3;
    do {
      if (row >= 0 && col < ncol && !a[row * ncol + col]) utah(row, col, ch++);
      row += 2; col -= 2;
    } while (row < nrow && col >= 0);
    row += 3; col += 1;
  } while (row < nrow || col < ncol);
  // Coin inférieur droit resté libre : motif fixe (deux modules noirs), marqué −1.
  if (!a[nrow * ncol - 1]) { a[nrow * ncol - 1] = -1; a[nrow * ncol - ncol - 2] = -1; }
  return a;
}

/** Mots de code complets (données, remplissage, correction) et taille retenue. */
export function codewords(text) {
  const data = encodeAscii(text);
  const size = SIZES.find(([, d]) => d >= data.length);
  if (!size) throw new RangeError(`Texte trop long pour un Data Matrix 48×48 (${data.length} mots, 174 au plus).`);
  const [, nData, nEcc] = size;
  // Remplissage : 129, puis des valeurs pseudo-aléatoires (randomisation 253).
  if (data.length < nData) data.push(129);
  while (data.length < nData) {
    // Position (à partir de 1) du mot de remplissage dans le flux.
    const p = data.length + 1;
    let v = 129 + ((149 * p) % 253) + 1;
    if (v > 254) v -= 254;
    data.push(v);
  }
  return { size, words: [...data, ...reedSolomon(data, nEcc)] };
}

/**
 * Texte → symbole Data Matrix : { size, modules } où modules[y][x] vaut true pour un module noir.
 * Pas de zone de silence : à ajouter au rendu (au moins 1 module, 2 conseillés).
 */
export function dataMatrix(text) {
  const { size: [side, , , regions], words } = codewords(text);
  const region = side / regions - 2;
  const n = region * regions;
  const map = placement(n, n);
  const modules = Array.from({ length: side }, () => new Array(side).fill(false));
  // Motifs de repérage de chaque région : L plein à gauche et en bas, pointillés en haut et à droite.
  const step = region + 2;
  for (let ry = 0; ry < regions; ry++) {
    for (let rx = 0; rx < regions; rx++) {
      const y0 = ry * step;
      const x0 = rx * step;
      for (let i = 0; i < step; i++) {
        modules[y0 + i][x0] = true;
        modules[y0 + step - 1][x0 + i] = true;
        modules[y0][x0 + i] = i % 2 === 0;
        modules[y0 + i][x0 + step - 1] = i % 2 === 1;
      }
    }
  }
  // Données : chaque case de la matrice de placement est reportée dans sa région.
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const v = map[r * n + c];
      const dark = v === -1 || (v > 0 && (words[Math.floor(v / 10) - 1] & (1 << (8 - (v % 10)))) !== 0);
      modules[r + 2 * Math.floor(r / region) + 1][c + 2 * Math.floor(c / region) + 1] = dark;
    }
  }
  return { size: side, modules };
}

/** Chemin SVG des modules noirs (un rectangle par suite horizontale), décalé de `quiet` modules. */
export function dataMatrixPath({ modules }, quiet = 2) {
  let d = '';
  modules.forEach((line, y) => {
    for (let x = 0; x < line.length; x++) {
      if (!line[x]) continue;
      let w = 1;
      while (line[x + w]) w++;
      d += `M${x + quiet} ${y + quiet}h${w}v1h${-w}z`;
      x += w - 1;
    }
  });
  return d;
}
