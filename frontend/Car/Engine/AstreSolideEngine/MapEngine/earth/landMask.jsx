/**
 * Masques des terres en Web Mercator : les contours des pays (GET /borders) remplis pixel par pixel à un niveau de
 * zoom, avec une table de sommes (image intégrale) pour savoir en temps constant si une boîte est entièrement sur
 * terre. Un masque par continent (morceaux de pays rangés par continent) : chaque nom de continent se centre dans
 * ses propres terres et ne dépasse jamais de ses littoraux.
 */
// Latitude maximale du Web Mercator.
import { MAX_LATITUDE } from '../mercator.jsx';

/** Niveau le plus fin rempli (continents écrits aux niveaux 1 et 2). */
export const LAND_MAX_ZOOM = 2;

/** Position Web Mercator au niveau z, en pixels d'une tuile de 256 (comme labelTiles.worldPx). */
function worldPx(lon, lat, z) {
  const n = 256 * 2 ** z, la = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat)) * (Math.PI / 180);
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n];
}

/**
 * Continent d'un morceau de pays, d'après son point d'ancrage (lon, lat) : découpage simple des terres émergées.
 * Russie : son grand morceau s'ancre en Sibérie (Asie) ; Turquie, Caucase, péninsule Arabique : Asie ; isthme de
 * Panama : Amérique du Nord ; Nouvelle-Guinée orientale, Australie, Nouvelle-Zélande et Pacifique sud : Océanie.
 */
export function continentOf(lon, lat) {
  if (lat < -60) return 'antarctica';
  if (lon < -25 && lon > -170) return lat > 13 || (lat > 7 && lon < -77) ? 'north-america' : 'south-america';
  if (lon <= -170 || (lon >= 112 && lat < -10.5) || (lon > 141 && lat < 0)) return 'oceania';
  if (lon >= -25 && lon <= 60) {
    if (lat < 37.5) {
      // Péninsule Arabique, Levant, Chypre : Asie ; le reste au sud de la Méditerranée : Afrique.
      if (lon > 34.5 && lat > 12.5 && (lon > 42 || lat > 20)) return 'asia';
      if (lon > 32 && lat > 33.5) return 'asia';
      return 'africa';
    }
    // Anatolie et Caucase : Asie.
    if (lat < 42.5 && lon > 26.5) return 'asia';
    return 'europe';
  }
  return 'asia';
}

export class LandMask {
  /** `rings` : contours [lon, lat, lon, lat…] des morceaux de pays de ces terres. */
  constructor(rings = []) {
    this.rings = rings.filter((r) => Array.isArray(r) && r.length >= 6);
    this.levels = new Map();
  }

  get ready() { return this.rings.length > 0; }

  /**
   * Image intégrale du niveau z (calculée une fois), limitée à l'emprise des terres : origine (ox, oy), largeur w,
   * hauteur h ; sat[y * (w + 1) + x] = pixels de terre au-dessus et à gauche.
   */
  level(z) {
    if (z > LAND_MAX_ZOOM || !this.ready) return null;
    let lv = this.levels.get(z);
    if (lv) return lv;
    const W = 256 * 2 ** z, { ox, oy, w, h, land } = this.raster(z);
    const S = w + 1, sat = new Uint32Array(S * (h + 1));
    // Centre de gravité des terres en surface réelle : un pixel du Web Mercator couvre cos²(latitude) fois moins de
    // terrain qu'à l'équateur (centre vu sur le globe, pas déformé vers les pôles).
    let mass = 0, mx = 0, my = 0;
    for (let y = 0; y < h; y++) {
      let row = 0, rowX = 0;
      for (let x = 0; x < w; x++) { const v = land[y * w + x]; row += v; rowX += v * x; sat[(y + 1) * S + x + 1] = sat[y * S + x + 1] + row; }
      if (!row) continue;
      const k = 1 / Math.cosh(Math.PI * (1 - (2 * (y + oy + 0.5)) / W)) ** 2;
      mass += k * row; mx += k * rowX; my += k * row * (y + 0.5);
    }
    const center = mass ? [ox + mx / mass + 0.5, oy + my / mass] : null;
    lv = { ox, oy, w, h, sat, center };
    this.levels.set(z, lv);
    return lv;
  }

  /**
   * Pixels de ces terres au niveau z : origine (ox, oy), largeur w, hauteur h, et un octet par pixel (1 = terre).
   * Ici, les contours remplis ; RegionMask le remplace par une fonction d'appartenance.
   */
  raster(z) {
    const W = 256 * 2 ** z, rings = this.rings.map((r) => toPx(r, z));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const r of rings) { minX = Math.min(minX, r.minX); minY = Math.min(minY, r.minY); maxX = Math.max(maxX, r.maxX); maxY = Math.max(maxY, r.maxY); }
    const ox = Math.max(0, Math.floor(minX)), oy = Math.max(0, Math.floor(minY));
    const w = Math.max(1, Math.min(W, Math.ceil(maxX)) - ox), h = Math.max(1, Math.min(W, Math.ceil(maxY)) - oy);
    const land = new Uint8Array(w * h);
    for (const r of rings) fillRing(land, w, h, ox, oy, r);
    return { ox, oy, w, h, land };
  }

  /** Emprise des terres au niveau z, en pixels du niveau : [x0, y0, x1, y1], ou null. */
  bounds(z) {
    const lv = this.level(z);
    return lv ? [lv.ox, lv.oy, lv.ox + lv.w, lv.oy + lv.h] : null;
  }

  /** Centre de gravité des terres au niveau z (surface réelle), en pixels du niveau, ou null. */
  center(z) { return this.level(z)?.center ?? null; }

  /** Une boîte [x0, y0, x1, y1] (pixels du niveau z) est entièrement sur ces terres, sans aucun pixel de mer. */
  boxOnLand(box, z) {
    const lv = this.level(z);
    if (!lv) return false;
    const x0 = Math.floor(box[0]) - lv.ox, y0 = Math.floor(box[1]) - lv.oy, x1 = Math.ceil(box[2]) - lv.ox, y1 = Math.ceil(box[3]) - lv.oy;
    if (x0 < 0 || y0 < 0 || x1 > lv.w || y1 > lv.h || x1 <= x0 || y1 <= y0) return false;
    const S = lv.w + 1, s = lv.sat;
    return s[y1 * S + x1] - s[y0 * S + x1] - s[y1 * S + x0] + s[y0 * S + x0] === (x1 - x0) * (y1 - y0);
  }
}

/**
 * Masque d'une région connue par une fonction d'appartenance `inside(lon, lat)` au lieu de contours : les continents
 * de la Lune (moonCountries.continentAt), ou ceux de tout autre astre solide. Même interface que LandMask (emprise,
 * centre de gravité, boîte entièrement dedans) : le même moteur y pose les noms, à plat et sans dépasser.
 */
export class RegionMask extends LandMask {
  /** `inside(lon, lat)` : vrai si le point est dans la région. */
  constructor(inside) {
    super([]);
    this.inside = typeof inside === 'function' ? inside : null;
  }

  get ready() { return Boolean(this.inside); }

  /** Pixels de la région au niveau z : le centre de chaque pixel du Web Mercator est testé, l'emprise est rognée. */
  raster(z) {
    const W = 256 * 2 ** z, full = new Uint8Array(W * W);
    let minX = W, minY = W, maxX = -1, maxY = -1;
    for (let y = 0; y < W; y++) {
      // Latitude du centre de la rangée (inverse du Web Mercator).
      const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / W))) * (180 / Math.PI);
      for (let x = 0; x < W; x++) {
        if (!this.inside(((x + 0.5) / W) * 360 - 180, lat)) continue;
        full[y * W + x] = 1;
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    // Région vide : un pixel sans terre.
    if (maxX < 0) return { ox: 0, oy: 0, w: 1, h: 1, land: new Uint8Array(1) };
    const w = maxX - minX + 1, h = maxY - minY + 1, land = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) land.set(full.subarray((y + minY) * W + minX, (y + minY) * W + minX + w), y * w);
    return { ox: minX, oy: minY, w, h, land };
  }
}

/** Masques par continent, à partir des pays de GET /borders ({ parts: [{ lon, lat, ring }] }). */
export function continentLands(countries = []) {
  const groups = {};
  for (const c of countries || []) {
    for (const p of c?.parts || []) {
      if (!Array.isArray(p?.ring) || !Number.isFinite(p.lon) || !Number.isFinite(p.lat)) continue;
      (groups[continentOf(p.lon, p.lat)] ??= []).push(p.ring);
    }
  }
  const out = {};
  for (const [k, rings] of Object.entries(groups)) out[k] = new LandMask(rings);
  return out;
}

/** Contour en pixels du niveau z, avec son emprise. */
function toPx(ring, z) {
  const n = ring.length / 2, xs = new Float64Array(n), ys = new Float64Array(n);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const [x, y] = worldPx(ring[2 * i], ring[2 * i + 1], z);
    xs[i] = x; ys[i] = y;
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return { xs, ys, n, minX, minY, maxX, maxY };
}

/** Remplit un contour (règle pair-impair, centres des pixels) dans le masque d'origine (ox, oy). */
function fillRing(land, w, h, ox, oy, { xs, ys, n, minY, maxY }) {
  const r0 = Math.max(0, Math.ceil(minY - oy - 0.5)), r1 = Math.min(h - 1, Math.floor(maxY - oy - 0.5));
  const cuts = [];
  for (let row = r0; row <= r1; row++) {
    const cy = row + oy + 0.5;
    cuts.length = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ya = ys[j], yb = ys[i];
      if ((ya > cy) !== (yb > cy)) cuts.push(xs[j] + ((cy - ya) * (xs[i] - xs[j])) / (yb - ya) - ox);
    }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const a = Math.max(0, Math.ceil(cuts[k] - 0.5)), b = Math.min(w - 1, Math.floor(cuts[k + 1] - 0.5));
      for (let x = a; x <= b; x++) land[row * w + x] = 1;
    }
  }
}
