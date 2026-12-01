/**
 * Noms à plat sur la carte de la Terre : pays, villes et lieux habités écrits dans des tuiles transparentes posées
 * sur le globe CesiumJS (comme les rues). Ils tournent avec la Terre, se couchent en vue 3/4 et restent visibles
 * depuis l'espace (continents dès le niveau 1).
 *
 * Ordre d'apparition selon le zoom (voir LEVELS) : continents (dans la langue la plus parlée du continent), pays
 * (dans leur langue et leur écriture, à la plus grande taille qui tient dans leurs frontières), capitales, grandes
 * agglomérations, villes, petites villes, villages, hameaux, lieux-dits : deux niveaux de zoom entre chaque catégorie.
 *
 * Sans chevauchement et jamais coupés entre deux tuiles : le choix des noms est déterministe. Pays et villes : grille
 * de cases au niveau de zoom (le plus important de chaque case, refusé si une case voisine en garde un plus
 * important qui le chevauche), calculée de la même façon par chaque tuile. Lieux des tuiles OpenFreeMap : choisis
 * dans leur tuile de données, entiers dedans, sans chevaucher un pays ou une ville gardés.
 */
// Lieux habités d'une tuile de données, réglages par type et clé de comparaison des noms.
import { placeKey, placesFromTile } from './roadStyle.jsx';
// Latitude maximale du Web Mercator.
import { MAX_LATITUDE } from '../mercator.jsx';
// Masque des terres : les continents ne dépassent jamais des littoraux.
import { continentLands } from './landMask.jsx';

/** Niveaux couverts : dès le niveau 1 (la Terre entière), jusqu'au niveau le plus fin des rues. */
export const LABEL_MIN_ZOOM = 1;
export const LABEL_MAX_ZOOM = 17;
/** Niveau des tuiles de données OpenFreeMap (lieux habités), et premier niveau où elles sont lues. */
const DATA_MAX_ZOOM = 14;
const PLACES_MIN_ZOOM = 6;
/** Taille d'une case de la grille anti-chevauchement (pixels d'une tuile de 256) et cases voisines examinées. */
const CELL = 64;
const REACH = 4;
/** Police des noms. */
const FONT = '"Google Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * Niveaux des noms, du plus loin au plus près ; chaque catégorie a son niveau de tuile d'apparition (minZoom), deux
 * niveaux après la précédente, et reste ensuite (sauf continents, puis pays, qui s'effacent en zoomant) :
 *   continents 1-2 · pays 3-8 · capitales et grandes agglomérations (≥ 1 million) 5 · villes (≥ 100 000) 7 ·
 *   petites villes 9 · villages 11 · hameaux et quartiers 13 · lieux-dits 15.
 * Chaque nom est écrit traduit en français ; au-dessus, en tout petit, son nom local (langue et écriture de la région).
 * Style : taille (pixels d'une tuile de 256, avant l'échelle d'affichage), graisse, couleur ; order : priorité de pose.
 */
export const LEVELS = {
  // Continents : centrés dans leurs terres, à la plus grande taille qui tient sans dépasser des littoraux (15 à 6).
  continent: { order: 0, minZoom: 1, maxZoom: 2, size: 15, min: 6, weight: 600, color: 'rgba(255,255,255,0.62)' },
  // Pays : taille la plus grande qui tient dans ses frontières, de 13 à 7.
  country: { order: 1, minZoom: 3, maxZoom: 8, size: 13, min: 7, weight: 600, color: 'rgba(255,255,255,0.78)' },
  // Capitales et grandes agglomérations (≥ 1 million) : même niveau, même taille.
  capital: { order: 2, minZoom: 5, size: 13, weight: 700, color: '#ffffff' },
  metro: { order: 2, minZoom: 5, size: 13, weight: 700, color: '#ffffff' },
  city: { order: 3, minZoom: 7, size: 11, weight: 600, color: 'rgba(242,245,250,0.96)' },
  town: { order: 4, minZoom: 9, size: 10, weight: 500, color: 'rgba(230,235,243,0.94)' },
  village: { order: 5, minZoom: 11, size: 9.5, weight: 500, color: 'rgba(220,226,236,0.9)' },
  hamlet: { order: 6, minZoom: 13, size: 9, weight: 500, color: 'rgba(210,218,230,0.86)' },
  locality: { order: 7, minZoom: 15, size: 8.5, weight: 500, color: 'rgba(200,210,224,0.82)' },
};
/** Nom local écrit en petit au-dessus du nom traduit : taille relative et couleur. */
export const NATIVE_RATIO = 0.62;
const NATIVE_COLOR = 'rgba(255,255,255,0.7)';
/** Halo sombre de tous les noms. */
export const LABEL_HALO = 'rgba(0,0,0,0.6)';
/**
 * Correction de taille mesurée sur téléphone : CesiumJS agrandit un pixel de tuile d'environ 1,45 fois plus que
 * l'estimation des rues (roadDisplayScale) ; sans elle, un nom de 13 pixels s'affichait à près de 30 pixels.
 */
export const LABEL_SCALE = 0.69;

/**
 * Continents, écrits seuls quand la Terre est vue de loin (niveaux 1 et 2) ; les pays prennent le relais au niveau 3.
 * id : ses terres (landMask.continentOf) ; lon, lat : son centre, qui départage deux places aussi centrées.
 */
export const CONTINENTS = [
  // Nom français, et au-dessus le nom dans la langue la plus parlée du continent (langue maternelle) : mandarin,
  // arabe, anglais, espagnol, russe ; Antarctique sans population : anglais (langue du traité).
  { id: 'asia', text: 'Asie', native: '亚洲', lon: 92, lat: 47 }, { id: 'africa', text: 'Afrique', native: 'أفريقيا', lon: 19, lat: 6 },
  { id: 'north-america', text: 'Amérique du Nord', native: 'North America', lon: -100, lat: 47 },
  { id: 'south-america', text: 'Amérique du Sud', native: 'América del Sur', lon: -59, lat: -14 },
  { id: 'europe', text: 'Europe', native: 'Европа', lon: 16, lat: 53 }, { id: 'oceania', text: 'Océanie', native: 'Oceania', lon: 134, lat: -25 },
  { id: 'antarctica', text: 'Antarctique', native: 'Antarctica', lon: 30, lat: -78 },
];

/** Position Web Mercator au niveau z, en pixels d'une tuile de 256 (x vers l'est, y vers le sud). */
export function worldPx(lon, lat, z) {
  const n = 256 * 2 ** z, la = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat)) * (Math.PI / 180);
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n];
}

/** Capitales espacées (espaces fines entre les lettres), pour les pays. */
export const spaced = (text) => {
  const t = String(text);
  // Écritures latine, grecque et cyrillique : capitales espacées ; les autres (chinois, arabe, indiennes…) restent
  // telles quelles (pas de capitales, et des espaces casseraient les liaisons entre lettres).
  if (!/^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\s\p{P}\p{N}]+$/u.test(t)) return t;
  return [...t.toLocaleUpperCase('fr')].join(' ');
};

/** Catégorie d'une ville de l'app : capitale, grande agglomération (≥ 1 million), ville (≥ 100 000), petite ville. */
export const cityLevel = (c) => {
  if (c?.capital) return 'capital';
  const pop = c?.pop || 0;
  return pop >= 1e6 ? 'metro' : pop >= 1e5 ? 'city' : 'town';
};

/**
 * Noms à poser : continents, pays (dans leur ordre d'importance, avec leur contour), puis villes de l'app (triées par
 * population). Chaque nom : texte, position, catégorie (level), priorité (petite = posée d'abord : catégorie, puis
 * importance) et niveaux d'apparition de sa catégorie.
 */
/** Nom local à écrire au-dessus : seulement s'il diffère du nom traduit (accents et majuscules ignorés). */
const fold = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export const nativeLine = (main, local) => (local && fold(local) !== fold(main) ? String(local).trim() : null);
const entry = (level, fields, i) => ({ ...fields, level, kind: level, prio: LEVELS[level].order * 1e6 + i, minZoom: LEVELS[level].minZoom, maxZoom: LEVELS[level].maxZoom ?? LABEL_MAX_ZOOM });
export function labelEntries({ countries = [], cities = [], continents = CONTINENTS, continentMaxZoom = LEVELS.continent.maxZoom } = {}) {
  const out = [];
  // Continents de l'astre (ceux de la Terre par défaut). `anchor` : le nom vise ce point plutôt que le centre de gravité.
  continents.forEach((c, i) => out.push({ ...entry('continent', { id: c.id, text: spaced(c.text), compact: c.text.toLocaleUpperCase('fr'), native: nativeLine(c.text, c.native), lon: c.lon, lat: c.lat, anchor: Boolean(c.anchor) }, i), maxZoom: continentMaxZoom }));
  countries.forEach((c, i) => {
    // Sans contour (frontières pas encore reçues) : pas de nom, il pourrait déborder.
    if (!Number.isFinite(c?.lon) || !Number.isFinite(c?.lat) || !c.text || !Array.isArray(c.ring) || c.ring.length < 6) return;
    out.push(entry('country', { text: spaced(c.text), native: nativeLine(c.text, c.native), lon: c.lon, lat: c.lat, ring: c.ring }, i));
  });
  cities.forEach((c, i) => {
    const text = c?.nameFr || c?.name;
    if (!Number.isFinite(c?.lon) || !Number.isFinite(c?.lat) || !text) return;
    out.push(entry(cityLevel(c), { text, native: nativeLine(text, c.native || c.name), lon: c.lon, lat: c.lat }, i));
  });
  return out;
}

/** Style d'un nom (pays, ou ville et lieu selon leur niveau). */
export const styleOf = (e) => LEVELS[e.level] ?? LEVELS.town;

/** Boîte d'un nom en pixels du niveau (centrée sur sa position), à une taille de police donnée. */
function boxAt(e, px, py, font, weight, measure, scale) {
  // Nom traduit, et nom local en petit au-dessus (sa hauteur s'ajoute en haut de la boîte).
  const nf = font * NATIVE_RATIO, nw = e.native ? measure(e.native, nf, 500) : 0;
  const hw = Math.max(measure(e.text, font, weight), nw) / 2 + 2 * scale, hh = font * 0.62, top = e.native ? nf * 1.2 : 0;
  return [px - hw, py - hh - top, px + hw, py + hh];
}

/** Contour d'un pays en pixels du niveau z, longitudes ramenées à ±180° du nom (pays à cheval sur l'antiméridien). */
export function ringPx(ring, lon0, z) {
  const out = new Array(ring.length);
  for (let i = 0; i < ring.length; i += 2) {
    let lon = ring[i];
    while (lon - lon0 > 180) lon -= 360;
    while (lon - lon0 < -180) lon += 360;
    const [x, y] = worldPx(lon, ring[i + 1], z);
    out[i] = x; out[i + 1] = y;
  }
  return out;
}

/** Point dans un polygone (contour plat x, y…), par le nombre de croisements. */
function inPolygon(x, y, r) {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Deux segments se croisent. */
function crosses(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx), d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

/**
 * Une boîte tient entière dans un contour : ses quatre coins dedans, aucun sommet du contour dans la boîte et aucun
 * côté du contour qui traverse un bord de la boîte. Le nom ne dépasse jamais des frontières ni des littoraux.
 */
export function boxInRing([x0, y0, x1, y1], r) {
  if (!inPolygon(x0, y0, r) || !inPolygon(x1, y0, r) || !inPolygon(x0, y1, r) || !inPolygon(x1, y1, r)) return false;
  const edges = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const ax = r[j], ay = r[j + 1], bx = r[i], by = r[i + 1];
    if (bx > x0 && bx < x1 && by > y0 && by < y1) return false;
    for (const [cx, cy, dx, dy] of edges) if (crosses(ax, ay, bx, by, cx, cy, dx, dy)) return false;
  }
  return true;
}

/**
 * Boîte d'un nom en pixels du niveau. Pays : la plus grande taille, de 13 à 7 (avant l'échelle d'affichage), qui
 * tient entière dans ses frontières ; aucune : null (le pays attend un zoom où il a la place).
 */
function boxOf(e, px, py, z, measure, scale) {
  const st = styleOf(e, z);
  if (e.kind === 'country') {
    const ring = ringPx(e.ring, e.lon, z);
    for (let size = st.size; size >= st.min; size *= 0.88) {
      const font = size * scale, box = boxAt(e, px, py, font, st.weight, measure, scale);
      if (boxInRing(box, ring)) return { ...e, px, py, font, weight: st.weight, color: st.color, box };
    }
    return null;
  }
  const font = st.size * scale;
  return { ...e, px, py, font, weight: st.weight, color: st.color, box: boxAt(e, px, py, font, st.weight, measure, scale) };
}
/** Marge sur terre voulue autour d'un nom de continent (part de sa taille de police) : il ne frôle pas les côtes. */
const CONTINENT_MARGIN = 0.5;
/** Rayon autour du centre de gravité (part de l'emprise du continent) où un nom reste « centré ». */
const CONTINENT_NEAR = 0.2;

/**
 * Place d'un nom de continent au niveau z, dans ses propres terres (`land` : son masque, landMask.jsx) : la plus
 * grande taille (de 15 à 6) à laquelle il tient entièrement sur terre, avec une marge, près du centre de gravité du
 * continent (sa surface réelle sur le globe), en capitales espacées puis serrées ; à cette taille, la place la plus
 * proche de ce centre. Si rien ne tient près du centre : la place la plus proche qui tient, sans marge. Aucune : null
 * (jamais de nom qui dépasse des littoraux).
 */
export function placeContinent(e, z, land, measure, scale) {
  const area = land?.ready ? land.bounds(z) : null;
  if (!area) return null;
  const st = LEVELS.continent, [cx, cy] = (e.anchor ? null : land.center(z)) ?? worldPx(e.lon, e.lat, z), coarse = 2 ** z;
  // Le bloc des deux lignes est centré sur le centre de gravité. Rayon « centré » : un cinquième de l'emprise du continent autour de son centre de gravité.
  const near = (CONTINENT_NEAR * Math.max(area[2] - area[0], area[3] - area[1])) ** 2;
  const variants = [e.text, e.compact].filter((t, i, a) => t && a.indexOf(t) === i);
  const clear = (b, g) => land.boxOnLand([b[0] - g, b[1] - g, b[2] + g, b[3] + g], z);
  // Plus proche place du centre où le nom tient (avec la marge `g`, et dans le rayon centré si demandé), ou null.
  const nearest = (rel, g, centered) => {
    let best = null;
    // Centre du bloc (nom et nom local au-dessus) par rapport au point de pose.
    const ox = (rel[0] + rel[2]) / 2, oy = (rel[1] + rel[3]) / 2;
    const tryAt = (px, py) => {
      const d = (px + ox - cx) ** 2 + (py + oy - cy) ** 2;
      if ((centered && d > near) || (best && d >= best.d)) return;
      const box = [px + rel[0], py + rel[1], px + rel[2], py + rel[3]];
      if (clear(box, g)) best = { px, py, box, d };
    };
    for (let py = area[1] - rel[1]; py <= area[3] - rel[3]; py += coarse) {
      for (let px = area[0] - rel[0]; px <= area[2] - rel[2]; px += coarse) tryAt(px, py);
    }
    // Affinée au pixel autour de la place trouvée.
    if (best) { const c = best; for (let dy = 1 - coarse; dy < coarse; dy++) for (let dx = 1 - coarse; dx < coarse; dx++) tryAt(c.px + dx, c.py + dy); }
    return best;
  };
  // D'abord centré avec sa marge (taille réduite plutôt que décentrée), sinon la place la plus proche qui tient.
  for (const centered of [true, false]) {
    for (let size = st.size; size >= st.min; size *= 0.9) {
      const font = size * scale, g = centered ? Math.max(1, Math.round(font * CONTINENT_MARGIN)) : 1;
      for (const text of variants) {
        const b = nearest(boxAt({ ...e, text }, 0, 0, font, st.weight, measure, scale), g, centered);
        if (b) return { ...e, text, px: b.px, py: b.py, font, weight: st.weight, color: st.color, box: b.box };
      }
    }
  }
  return null;
}

/** Niveau de référence où la place de chaque nom de continent est calculée (le plus lointain où il est écrit). */
export const CONTINENT_REF_ZOOM = 1;
/** Un nom placé au niveau de référence, exprimé au niveau z : mêmes lieu et taille sur le globe (pixels × 2^écart). */
export function atZoom(ref, z) {
  const k = 2 ** (z - CONTINENT_REF_ZOOM);
  return k === 1 ? ref : { ...ref, px: ref.px * k, py: ref.py * k, font: ref.font * k, box: ref.box.map((v) => v * k) };
}

const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const intersects = (box, x0, y0, x1, y1) => box[0] < x1 && box[2] > x0 && box[1] < y1 && box[3] > y0;

/**
 * Pays et villes gardés autour d'une zone (pixels du niveau z) : grille de cases, le plus important de chaque case,
 * refusé si une case voisine garde un nom plus important qui le chevauche. Déterministe : chaque tuile qui calcule
 * la même zone garde les mêmes noms (aucun nom coupé entre deux tuiles).
 */
export function planGlobal(entries, z, [x0, y0, x1, y1], { measure, scale = 1, land = null, cache = null }) {
  // Zone élargie : les cases voisines des cases de la zone.
  const m = (REACH + 1) * CELL, ex0 = x0 - m, ey0 = y0 - m, ex1 = x1 + m, ey1 = y1 + m;
  // Le plus important de chaque case (un pays qui ne tient pas dans ses frontières n'occupe pas de case).
  const boxed = new Map();
  for (const e of entries) {
    if (z < e.minZoom || z > e.maxZoom) continue;
    // Continent : place calculée une fois par niveau (centrée dans ses terres), ou aucune.
    let placed = null;
    if (e.kind === 'continent') {
      // Place calculée une seule fois, au niveau de référence, puis agrandie au niveau demandé : le nom garde le
      // même endroit et la même taille sur le globe à tous les niveaux (aucun saut quand les tuiles changent de niveau).
      const key = `${scale}|${e.id ?? e.text}`;
      const ref = cache?.has(key) ? cache.get(key) : placeContinent(e, CONTINENT_REF_ZOOM, land?.[e.id], measure, scale);
      cache?.set(key, ref);
      if (!ref) continue;
      placed = atZoom(ref, z);
    }
    const [px, py] = placed ? [placed.px, placed.py] : worldPx(e.lon, e.lat, z);
    if (px < ex0 || px > ex1 || py < ey0 || py > ey1) continue;
    const k = `${Math.floor(px / CELL)},${Math.floor(py / CELL)}`;
    const w = boxed.get(k);
    if (w && w.prio <= e.prio) continue;
    const b = placed || boxOf(e, px, py, z, measure, scale);
    if (b) boxed.set(k, b);
  }
  // Gardés : aucun gagnant voisin plus important qui chevauche.
  const kept = [];
  for (const [k, w] of boxed) {
    const [cx, cy] = k.split(',').map(Number);
    let ok = true;
    for (let dx = -REACH; dx <= REACH && ok; dx++) {
      for (let dy = -REACH; dy <= REACH && ok; dy++) {
        if (!dx && !dy) continue;
        const v = boxed.get(`${cx + dx},${cy + dy}`);
        if (v && v.prio < w.prio && overlap(v.box, w.box)) ok = false;
      }
    }
    if (ok) kept.push(w);
  }
  return kept;
}

/**
 * Lieux habités d'une tuile de données gardés au niveau z : type déjà à ce niveau, pas déjà nommé par une ville de
 * l'app proche, entier dans sa tuile de données (jamais coupé), sans chevaucher un nom gardé ni un lieu plus
 * important. Déterministe dans la tuile de données.
 */
export function planPlaces(places, z, dataBounds, globalKept, { measure, scale = 1 }) {
  const near = new Map();
  for (const g of globalKept) { const k = placeKey(g.text); (near.get(k) || near.set(k, []).get(k)).push(g); }
  const list = places
    .filter((p) => (LEVELS[p.level]?.minZoom ?? 99) <= z)
    .filter((p) => !(near.get(placeKey(p.name)) || []).some((g) => Math.abs(g.lon - p.lon) < 0.3 && Math.abs(g.lat - p.lat) < 0.3))
    .sort((a, b) => (LEVELS[a.level]?.order ?? 9) - (LEVELS[b.level]?.order ?? 9) || a.order - b.order);
  const kept = [];
  for (const p of list) {
    const [px, py] = worldPx(p.lon, p.lat, z);
    const e = boxOf({ text: p.name, native: nativeLine(p.name, p.local), lon: p.lon, lat: p.lat, kind: p.level, level: p.level, prio: (LEVELS[p.level]?.order ?? 9) * 1e6 + p.order }, px, py, z, measure, scale);
    const b = e.box;
    if (b[0] < dataBounds[0] || b[1] < dataBounds[1] || b[2] > dataBounds[2] || b[3] > dataBounds[3]) continue;
    if (globalKept.some((g) => overlap(g.box, b)) || kept.some((k) => overlap(k.box, b))) continue;
    kept.push(e);
  }
  return kept;
}

/**
 * Noms à écrire dans la tuile (z, x, y) : pays et villes gardés, plus les lieux de sa tuile de données ; positions
 * en pixels de la tuile de 256 (centre du nom). `places` : lieux de la tuile de données (placesFromTile), ou vide.
 */
export function planLabelTile(entries, places, { z, x, y }, { measure, scale = 1, land = null, cache = null }) {
  const t = [x * 256, y * 256, (x + 1) * 256, (y + 1) * 256];
  // Tuile de données des lieux, en pixels du niveau z.
  const dz = Math.min(z, DATA_MAX_ZOOM), f = 2 ** (z - dz), span = 256 * f;
  const dx = Math.floor(x / f), dy = Math.floor(y / f), data = [dx * span, dy * span, (dx + 1) * span, (dy + 1) * span];
  // Pays et villes gardés autour de la tuile et de sa tuile de données (même résultat pour toutes ses tuiles).
  const zone = [Math.min(t[0], data[0]), Math.min(t[1], data[1]), Math.max(t[2], data[2]), Math.max(t[3], data[3])];
  const global = planGlobal(entries, z, zone, { measure, scale, land, cache });
  const placed = places?.length ? planPlaces(places, z, data, global, { measure, scale }) : [];
  // Noms qui touchent la tuile, en pixels de la tuile.
  return [...global, ...placed]
    .filter((e) => intersects(e.box, t[0], t[1], t[2], t[3]))
    .map((e) => ({ text: e.text, native: e.native ?? null, x: e.px - t[0], y: e.py - t[1], font: e.font, weight: e.weight, color: e.color, kind: e.kind }));
}

/** Canevas du navigateur (OffscreenCanvas si disponible). */
const browserCanvas = (size) => {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(size, size);
  const c = document.createElement('canvas'); c.width = size; c.height = size; return c;
};

/**
 * Source de tuiles des noms à plat (même interface que les autres sources : loadImage, minZoom, maxZoom, info).
 * `getRoadSource` : la source des rues, dont les tuiles de données donnent les lieux habités.
 */
export class LabelTileSource {
  /**
   * `continents` : continents de l'astre ({ id, text, native?, lon, lat, anchor? }), ceux de la Terre par défaut ;
   * `land` : leurs masques par identifiant (sinon reçus plus tard par setLand) ; `continentMaxZoom` : dernier niveau
   * où ils sont écrits ; `maxZoom` : niveau le plus fin de la source.
   */
  constructor({ getRoadSource = () => null, makeCanvas = browserCanvas, continents = CONTINENTS, land = null, continentMaxZoom = LEVELS.continent.maxZoom, maxZoom = LABEL_MAX_ZOOM } = {}) {
    this.continents = continents; this.continentMaxZoom = continentMaxZoom;
    this.getRoadSource = getRoadSource;
    this.makeCanvas = makeCanvas;
    this.minZoom = LABEL_MIN_ZOOM;
    this.maxZoom = maxZoom;
    this.info = { projection: 'mercator' };
    this.countries = []; this.cities = []; this.entries = [];
    this.showCountries = true; this.showCities = true;
    // Version des données : un changement fait reconstruire le calque (tuiles redessinées).
    this.version = 0;
    // Échelle d'affichage (tuile agrandie à l'écran sur téléphone), comme les rues.
    this.displayScale = 1;
    this.measureCtx = null;
    // Terres de chaque continent (contours des pays) et places des continents déjà calculées.
    this.land = land ?? {};
    this.continentCache = new Map();
    // Masques fournis d'emblée (astre dont les continents sont connus sans chargement) : noms prêts tout de suite.
    if (land) this.rebuild();
  }

  /** Prête quand au moins un pays ou une ville est connu. */
  get ready() { return this.entries.length > 0; }

  setCountries(countries) { this.countries = Array.isArray(countries) ? countries : []; this.rebuild(); }
  /** Pays de GET /borders (tous leurs morceaux) : les terres de chaque continent, où poser son nom. */
  setLand(countries) {
    this.land = continentLands(countries);
    this.rebuild();
  }
  setCities(cities) { this.cities = Array.isArray(cities) ? cities : []; this.rebuild(); }
  setVisible({ countries = this.showCountries, cities = this.showCities } = {}) {
    if (countries === this.showCountries && cities === this.showCities) return;
    this.showCountries = countries; this.showCities = cities; this.rebuild();
  }
  setDisplayScale(k) {
    if (!(Number.isFinite(k) && k > 0)) return;
    const next = Math.min(1, Math.max(0.35, k));
    if (next !== this.displayScale) { this.displayScale = next; this.continentCache.clear(); this.version++; }
  }
  rebuild() {
    this.entries = labelEntries({ countries: this.showCountries ? this.countries : [], cities: this.showCities ? this.cities : [], continents: this.continents, continentMaxZoom: this.continentMaxZoom });
    this.continentCache.clear();
    this.version++;
  }

  /** Taille du canevas : 512 (texte net une fois la tuile agrandie). */
  sizeFor() { return 512; }

  measure(text, font, weight) {
    const m = (this.measureCtx ??= this.makeCanvas(4).getContext('2d'));
    m.font = `${weight} ${font}px ${FONT}`;
    return m.measureText(text).width;
  }

  /** Lieux habités de la tuile de données (lus dans la source des rues), ou rien. */
  async placesFor({ z, x, y }) {
    const src = this.getRoadSource();
    if (!this.showCities || z < PLACES_MIN_ZOOM || !src?.tileData || !src.ready) return [];
    const dz = Math.min(z, DATA_MAX_ZOOM), f = 2 ** (z - dz), coord = { z: dz, x: Math.floor(x / f), y: Math.floor(y / f) };
    try { const data = await src.tileData(coord); return data?.place ? placesFromTile(data.place, coord) : []; }
    catch { return []; }
  }

  /** Canevas de la tuile, ou un canevas vide de 4 pixels (rien à écrire). */
  async loadImage(coord) {
    const places = await this.placesFor(coord);
    const labels = planLabelTile(this.entries, places, coord, { measure: (t, f, w) => this.measure(t, f, w), scale: this.displayScale * LABEL_SCALE, land: this.land, cache: this.continentCache });
    if (!labels.length) return (this.blank ??= this.makeCanvas(4));
    const size = this.sizeFor(coord.z), s = size / 256, canvas = this.makeCanvas(size), ctx = canvas.getContext('2d');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = LABEL_HALO;
    for (const l of labels) {
      // Nom traduit.
      ctx.font = `${l.weight} ${l.font * s}px ${FONT}`;
      ctx.lineWidth = l.font * s * 0.28;
      ctx.fillStyle = l.color;
      ctx.strokeText(l.text, l.x * s, l.y * s);
      ctx.fillText(l.text, l.x * s, l.y * s);
      // Nom local, en tout petit juste au-dessus.
      if (l.native) {
        const nf = l.font * NATIVE_RATIO, ny = (l.y - l.font * 0.62 - nf * 0.6) * s;
        ctx.font = `500 ${nf * s}px ${FONT}`;
        ctx.lineWidth = nf * s * 0.3;
        ctx.fillStyle = NATIVE_COLOR;
        ctx.strokeText(l.native, l.x * s, ny);
        ctx.fillText(l.native, l.x * s, ny);
      }
    }
    return canvas;
  }

  dispose() { this.entries = []; }
}
