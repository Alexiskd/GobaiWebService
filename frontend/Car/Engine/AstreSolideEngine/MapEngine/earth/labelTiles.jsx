/**
 * Noms à plat sur la carte de la Terre : pays, villes et lieux habités écrits dans des tuiles transparentes posées
 * sur le globe CesiumJS (comme les rues). Ils tournent avec la Terre, se couchent en vue 3/4 et restent visibles
 * depuis l'espace (pays dès le niveau 1).
 *
 * Ordre d'apparition selon le zoom : les pays d'abord, puis les métropoles, les grandes villes, les villes, et les
 * lieux habités des tuiles OpenFreeMap (villes, villages, hameaux) de plus en plus près.
 *
 * Sans chevauchement et jamais coupés entre deux tuiles : le choix des noms est déterministe. Pays et villes : grille
 * de cases au niveau de zoom (le plus important de chaque case, refusé si une case voisine en garde un plus
 * important qui le chevauche), calculée de la même façon par chaque tuile. Lieux des tuiles OpenFreeMap : choisis
 * dans leur tuile de données, entiers dedans, sans chevaucher un pays ou une ville gardés.
 */
// Lieux habités d'une tuile de données, réglages par type et clé de comparaison des noms.
import { PLACE_CLASSES, placeKey, placesFromTile } from './roadStyle.jsx';
// Latitude maximale du Web Mercator.
import { MAX_LATITUDE } from '../mercator.jsx';

/** Niveaux couverts : dès le niveau 1 (la Terre entière), jusqu'au niveau le plus fin des rues. */
export const LABEL_MIN_ZOOM = 1;
export const LABEL_MAX_ZOOM = 17;
/** Niveau des tuiles de données OpenFreeMap (lieux habités), et premier niveau où elles sont lues. */
const DATA_MAX_ZOOM = 14;
const PLACES_MIN_ZOOM = 6;
/** Taille d'une case de la grille anti-chevauchement (pixels d'une tuile de 256) et cases voisines examinées. */
const CELL = 128;
const REACH = 3;
/** Police des noms. */
const FONT = '"Google Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * Style par type de nom : taille (pixels d'une tuile de 256, avant l'échelle d'affichage), graisse, couleur. Pays en
 * capitales espacées, taille fixe à l'écran. Villes : quatre niveaux, comme les étiquettes de l'app (0 métropole … 3 petite ville).
 */
export const LABEL_STYLE = {
  country: { size: () => 13, weight: 600, color: 'rgba(255,255,255,0.78)' },
  city: [
    { size: 13, weight: 700, color: '#ffffff' },
    { size: 12, weight: 600, color: '#ffffff' },
    { size: 11, weight: 600, color: 'rgba(242,245,250,0.96)' },
    { size: 10, weight: 500, color: 'rgba(225,231,240,0.92)' },
  ],
  halo: 'rgba(0,0,0,0.6)',
};
/**
 * Correction de taille mesurée sur téléphone : CesiumJS agrandit un pixel de tuile d'environ 1,45 fois plus que
 * l'estimation des rues (roadDisplayScale) ; sans elle, un nom de 13 pixels s'affichait à près de 30 pixels.
 */
export const LABEL_SCALE = 0.69;
/** Niveau d'apparition des villes de l'app selon leur niveau (métropole dès 3, petite ville dès 8). */
const CITY_MIN_ZOOM = [3, 4, 6, 8];

/** Position Web Mercator au niveau z, en pixels d'une tuile de 256 (x vers l'est, y vers le sud). */
export function worldPx(lon, lat, z) {
  const n = 256 * 2 ** z, la = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat)) * (Math.PI / 180);
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n];
}

/** Capitales espacées (espaces fines entre les lettres), pour les pays. */
export const spaced = (text) => [...String(text).toLocaleUpperCase('fr')].join(' ');

/** Niveau d'une ville de l'app : 0 métropole (8 M), 1 grande ville (2 M) ou capitale, 2 ville (300 000), 3 sinon. */
export const cityTier = (c) => {
  const pop = c?.pop || 0;
  if (pop >= 8e6) return 0;
  if (pop >= 2e6 || c?.capital) return 1;
  return pop >= 3e5 ? 2 : 3;
};

/**
 * Noms à poser : pays (dans leur ordre d'importance, du niveau 1 au niveau 7 selon leur rang) puis villes de l'app
 * (triées par population, dès le niveau 3 à 8 selon leur taille). Chaque nom : texte, position, type, niveau de
 * style, priorité (petite = posée d'abord) et niveaux d'apparition.
 */
export function labelEntries({ countries = [], cities = [] } = {}) {
  const out = [];
  countries.forEach((c, i) => {
    if (!Number.isFinite(c?.lon) || !Number.isFinite(c?.lat) || !c.text) return;
    const rank = Number.isFinite(c.rank) ? c.rank : 5;
    out.push({ text: spaced(c.text), lon: c.lon, lat: c.lat, kind: 'country', prio: i, minZoom: rank <= 2 ? 1 : rank <= 3 ? 2 : rank <= 4 ? 3 : 4, maxZoom: 7 });
  });
  cities.forEach((c, i) => {
    const text = c?.nameFr || c?.name;
    if (!Number.isFinite(c?.lon) || !Number.isFinite(c?.lat) || !text) return;
    const tier = cityTier(c);
    out.push({ text, lon: c.lon, lat: c.lat, kind: 'city', tier, prio: 100000 + tier * 100000 + i, minZoom: CITY_MIN_ZOOM[tier], maxZoom: LABEL_MAX_ZOOM });
  });
  return out;
}

/** Style d'un nom (pays, ou ville et lieu selon leur niveau). */
export const styleOf = (e, z) => (e.kind === 'country' ? { ...LABEL_STYLE.country, size: LABEL_STYLE.country.size(z) } : LABEL_STYLE.city[Math.max(0, Math.min(3, e.tier ?? 3))]);

/** Boîte d'un nom en pixels du niveau (centrée sur sa position). */
function boxOf(e, px, py, z, measure, scale) {
  const st = styleOf(e, z), font = st.size * scale, hw = measure(e.text, font, st.weight) / 2 + 2 * scale, hh = font * 0.62;
  return { ...e, px, py, font, weight: st.weight, color: st.color, box: [px - hw, py - hh, px + hw, py + hh] };
}
const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const intersects = (box, x0, y0, x1, y1) => box[0] < x1 && box[2] > x0 && box[1] < y1 && box[3] > y0;

/**
 * Pays et villes gardés autour d'une zone (pixels du niveau z) : grille de cases, le plus important de chaque case,
 * refusé si une case voisine garde un nom plus important qui le chevauche. Déterministe : chaque tuile qui calcule
 * la même zone garde les mêmes noms (aucun nom coupé entre deux tuiles).
 */
export function planGlobal(entries, z, [x0, y0, x1, y1], { measure, scale = 1 }) {
  // Zone élargie : les cases voisines des cases de la zone.
  const m = (REACH + 1) * CELL, ex0 = x0 - m, ey0 = y0 - m, ex1 = x1 + m, ey1 = y1 + m;
  // Le plus important de chaque case.
  const winners = new Map();
  for (const e of entries) {
    if (z < e.minZoom || z > e.maxZoom) continue;
    const [px, py] = worldPx(e.lon, e.lat, z);
    if (px < ex0 || px > ex1 || py < ey0 || py > ey1) continue;
    const k = `${Math.floor(px / CELL)},${Math.floor(py / CELL)}`;
    const w = winners.get(k);
    if (!w || e.prio < w.prio) winners.set(k, { ...e, px, py });
  }
  // Boîtes des gagnants.
  const boxed = new Map();
  for (const [k, w] of winners) boxed.set(k, boxOf(w, w.px, w.py, z, measure, scale));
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
    .filter((p) => (PLACE_CLASSES[p.place]?.minZoom ?? 99) <= z)
    .filter((p) => !(near.get(placeKey(p.name)) || []).some((g) => Math.abs(g.lon - p.lon) < 0.3 && Math.abs(g.lat - p.lat) < 0.3))
    .sort((a, b) => a.order - b.order);
  const kept = [];
  for (const p of list) {
    const [px, py] = worldPx(p.lon, p.lat, z);
    const e = boxOf({ text: p.name, lon: p.lon, lat: p.lat, kind: 'place', tier: p.tier, prio: p.order }, px, py, z, measure, scale);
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
export function planLabelTile(entries, places, { z, x, y }, { measure, scale = 1 }) {
  const t = [x * 256, y * 256, (x + 1) * 256, (y + 1) * 256];
  // Tuile de données des lieux, en pixels du niveau z.
  const dz = Math.min(z, DATA_MAX_ZOOM), f = 2 ** (z - dz), span = 256 * f;
  const dx = Math.floor(x / f), dy = Math.floor(y / f), data = [dx * span, dy * span, (dx + 1) * span, (dy + 1) * span];
  // Pays et villes gardés autour de la tuile et de sa tuile de données (même résultat pour toutes ses tuiles).
  const zone = [Math.min(t[0], data[0]), Math.min(t[1], data[1]), Math.max(t[2], data[2]), Math.max(t[3], data[3])];
  const global = planGlobal(entries, z, zone, { measure, scale });
  const placed = places?.length ? planPlaces(places, z, data, global, { measure, scale }) : [];
  // Noms qui touchent la tuile, en pixels de la tuile.
  return [...global, ...placed]
    .filter((e) => intersects(e.box, t[0], t[1], t[2], t[3]))
    .map((e) => ({ text: e.text, x: e.px - t[0], y: e.py - t[1], font: e.font, weight: e.weight, color: e.color, kind: e.kind }));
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
  constructor({ getRoadSource = () => null, makeCanvas = browserCanvas } = {}) {
    this.getRoadSource = getRoadSource;
    this.makeCanvas = makeCanvas;
    this.minZoom = LABEL_MIN_ZOOM;
    this.maxZoom = LABEL_MAX_ZOOM;
    this.info = { projection: 'mercator' };
    this.countries = []; this.cities = []; this.entries = [];
    this.showCountries = true; this.showCities = true;
    // Version des données : un changement fait reconstruire le calque (tuiles redessinées).
    this.version = 0;
    // Échelle d'affichage (tuile agrandie à l'écran sur téléphone), comme les rues.
    this.displayScale = 1;
    this.measureCtx = null;
  }

  /** Prête quand au moins un pays ou une ville est connu. */
  get ready() { return this.entries.length > 0; }

  setCountries(countries) { this.countries = Array.isArray(countries) ? countries : []; this.rebuild(); }
  setCities(cities) { this.cities = Array.isArray(cities) ? cities : []; this.rebuild(); }
  setVisible({ countries = this.showCountries, cities = this.showCities } = {}) {
    if (countries === this.showCountries && cities === this.showCities) return;
    this.showCountries = countries; this.showCities = cities; this.rebuild();
  }
  setDisplayScale(k) {
    if (!(Number.isFinite(k) && k > 0)) return;
    const next = Math.min(1, Math.max(0.35, k));
    if (next !== this.displayScale) { this.displayScale = next; this.version++; }
  }
  rebuild() {
    this.entries = labelEntries({ countries: this.showCountries ? this.countries : [], cities: this.showCities ? this.cities : [] });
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
    const labels = planLabelTile(this.entries, places, coord, { measure: (t, f, w) => this.measure(t, f, w), scale: this.displayScale * LABEL_SCALE });
    if (!labels.length) return (this.blank ??= this.makeCanvas(4));
    const size = this.sizeFor(coord.z), s = size / 256, canvas = this.makeCanvas(size), ctx = canvas.getContext('2d');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = LABEL_STYLE.halo;
    for (const l of labels) {
      ctx.font = `${l.weight} ${l.font * s}px ${FONT}`;
      ctx.lineWidth = l.font * s * 0.28;
      ctx.fillStyle = l.color;
      ctx.strokeText(l.text, l.x * s, l.y * s);
      ctx.fillText(l.text, l.x * s, l.y * s);
    }
    return canvas;
  }

  dispose() { this.entries = []; }
}
