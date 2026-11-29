/**
 * Métro, RER et Transilien d'Île-de-France : réseau (lignes, tracés, tunnels, stations dans l'ordre) lu dans
 * OpenStreetMap, sans clé d'API.
 *
 * Source : l'API Overpass (https://overpass-api.de), relations `route=subway` (métro) et `route=train` des réseaux RER
 * et Transilien d'Île-de-France. Chaque relation est une
 * « mission » d'une ligne dans un sens (ex. ligne 7 : La Courneuve → Villejuif, et sa branche vers Mairie d'Ivry) :
 *  - ses voies (membres `way`, dans l'ordre) donnent le tracé, raccordé bout à bout ;
 *  - ses arrêts (membres `stop`, dans l'ordre) donnent les stations, projetées sur le tracé (kilomètre de chaque arrêt) ;
 *  - les étiquettes des voies placent les tunnels : `tunnel=yes` ou `layer` négatif → sous terre (profondeur selon le
 *    niveau), `bridge=yes` ou `layer` positif → viaduc (lignes 2 et 6 aériennes), sinon au niveau du sol.
 *
 * Fonctions pures, testées dans metro.spec.ts. Le service (metro.service.ts) interroge Overpass et garde le résultat.
 */

/** Requête Overpass : les relations de métro d'Île-de-France, leurs voies (étiquettes + géométrie) et leurs arrêts. */
export const OVERPASS_QUERY = `[out:json][timeout:120];
area["boundary"="administrative"]["admin_level"="4"]["name"="Île-de-France"]->.idf;
rel["type"="route"]["route"="subway"](area.idf)->.routes;
.routes out body;
way(r.routes);
out tags geom;
node(r.routes);
out body;`;

/** Requête Overpass : RER (A à E) et Transilien (H à V), lus à part (plus lourds ; le métro reste si elle échoue). */
export const OVERPASS_TRAIN_QUERY = `[out:json][timeout:180];
area["boundary"="administrative"]["admin_level"="4"]["name"="Île-de-France"]->.idf;
(
  rel["type"="route"]["route"="train"]["network"~"RER|Transilien",i](area.idf);
  rel["type"="route"]["route"="train"]["name"~"^(RER [A-E]|Transilien|Train [HJKLNPRUV] |Ligne [HJKLNPRUV] )",i](area.idf);
)->.routes;
.routes out body;
way(r.routes);
out tags geom;
node(r.routes);
out body;`;

/** Mode d'une ligne. */
export type LineMode = 'metro' | 'rer' | 'transilien';

/** Couleurs officielles des lignes (repli si la relation n'a pas d'étiquette `colour`). */
export const LINE_COLORS: Record<string, string> = {
  '1': '#FFCE00', '2': '#0064B0', '3': '#9F9825', '3bis': '#98D4E2', '4': '#C04191', '5': '#F28E42', '6': '#83C491',
  '7': '#F3A4BA', '7bis': '#83C491', '8': '#CEADD2', '9': '#D5C900', '10': '#E3B32A', '11': '#8D5E2A', '12': '#00814F',
  '13': '#98D4E2', '14': '#662483', '15': '#B90845', '16': '#F3A4BA', '17': '#D5C900', '18': '#00A88F',
  'rer-a': '#E2231A', 'rer-b': '#5291CE', 'rer-c': '#FFCE00', 'rer-d': '#00814F', 'rer-e': '#C04191',
  'tn-h': '#8D5E2A', 'tn-j': '#D5C900', 'tn-k': '#9F9825', 'tn-l': '#CEADD2', 'tn-n': '#00A88F', 'tn-p': '#F28E42',
  'tn-r': '#F3A4BA', 'tn-u': '#B90845', 'tn-v': '#A0C33B',
};

/** Profondeur d'un tunnel (m, négative) selon le niveau OSM : niveau −1 ≈ 18 m, chaque niveau de plus ≈ 8 m. */
export const tunnelDepthM = (layer: number) => -(10 + 8 * Math.max(1, Math.abs(layer || 1)));
/** Hauteur d'un viaduc au-dessus du sol (m). */
export const VIADUCT_M = 8;

export interface OsmNode { type: 'node'; id: number; lat: number; lon: number; tags?: Record<string, string> }
export interface OsmWay { type: 'way'; id: number; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] }
export interface OsmRelation {
  type: 'relation'; id: number; tags?: Record<string, string>;
  members?: { type: 'node' | 'way' | 'relation'; ref: number; role: string }[];
}
export type OsmElement = OsmNode | OsmWay | OsmRelation;

/** Un arrêt d'une mission : nom, position, kilomètre sur le tracé, hauteur (m, négative sous terre). */
export interface MetroStop { id: string; name: string; lon: number; lat: number; km: number; h: number; ref?: string }
/** Une mission : une ligne dans un sens, de son premier à son dernier arrêt. */
export interface MetroPattern {
  id: string; line: string; from: string; to: string; lengthKm: number;
  /** Tracé : [lon, lat, hauteur m]. */
  path: [number, number, number][];
  /** Kilomètre de chaque point du tracé (même longueur que path). */
  pathKm: number[];
  stops: MetroStop[];
}
export interface MetroLine { id: string; name: string; mode: LineMode; color: string; patterns: MetroPattern[] }
export interface MetroStation { id: string; name: string; lon: number; lat: number; h: number; lines: string[]; ref?: string }
export interface MetroNetwork { source: string; updatedAt: string; lines: MetroLine[]; stations: MetroStation[] }

const R_KM = 6371.0088;
const RAD = Math.PI / 180;

/** Distance entre deux points (km), formule de haversine. */
export function distKm(a: [number, number], b: [number, number]): number {
  const dLat = (b[1] - a[1]) * RAD, dLon = (b[0] - a[0]) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Hauteur (m) d'une voie d'après ses étiquettes : tunnel, viaduc ou sol. */
export function wayHeight(tags: Record<string, string> = {}): number {
  const layer = Number.parseInt(tags.layer ?? '', 10);
  if (tags.tunnel && tags.tunnel !== 'no') return tunnelDepthM(Number.isFinite(layer) ? layer : -1);
  if (Number.isFinite(layer) && layer < 0) return tunnelDepthM(layer);
  if ((tags.bridge && tags.bridge !== 'no') || (Number.isFinite(layer) && layer > 0)) return VIADUCT_M;
  // Au niveau du sol : le métro de Paris est presque entièrement souterrain ; une voie sans étiquette dans une
  // relation de métro est le plus souvent en tunnel (données partielles) : profondeur par défaut.
  return tags.railway === 'subway' && !tags.embankment && !tags.cutting ? tunnelDepthM(-1) : 0;
}

/**
 * Raccorde des voies bout à bout, dans l'ordre de la relation : chacune est retournée si besoin pour continuer la
 * précédente (le bout le plus proche). Renvoie le tracé [lon, lat, h].
 */
export function joinWays(ways: { coords: [number, number][]; h: number }[]): [number, number, number][] {
  const list = ways.filter((w) => w.coords.length >= 2);
  if (!list.length) return [];
  const out: [number, number, number][] = [];
  // Sens de la première voie : celui qui rapproche sa fin de la voie suivante.
  let first = list[0].coords;
  if (list.length > 1) {
    const next = list[1].coords;
    const endGap = Math.min(distKm(first.at(-1)!, next[0]), distKm(first.at(-1)!, next.at(-1)!));
    const startGap = Math.min(distKm(first[0], next[0]), distKm(first[0], next.at(-1)!));
    if (startGap < endGap) first = [...first].reverse();
  }
  for (const c of first) out.push([c[0], c[1], list[0].h]);
  for (let i = 1; i < list.length; i++) {
    const tail = out.at(-1)!;
    let c = list[i].coords;
    if (distKm([tail[0], tail[1]], c.at(-1)!) < distKm([tail[0], tail[1]], c[0])) c = [...c].reverse();
    // Premier point en double (voies jointives) : sauté.
    const start = distKm([tail[0], tail[1]], c[0]) < 0.002 ? 1 : 0;
    for (let k = start; k < c.length; k++) out.push([c[k][0], c[k][1], list[i].h]);
  }
  return out;
}

/** Kilomètre cumulé de chaque point d'un tracé. */
export function cumulativeKm(path: [number, number, number][]): number[] {
  const km = [0];
  for (let i = 1; i < path.length; i++) km.push(km[i - 1] + distKm([path[i - 1][0], path[i - 1][1]], [path[i][0], path[i][1]]));
  return km;
}

/**
 * Projette un point sur le tracé, à partir du segment `fromIndex` (les arrêts sont dans l'ordre) : renvoie le
 * kilomètre du point projeté, l'indice du segment et la hauteur à cet endroit.
 */
export function projectOnPath(path: [number, number, number][], km: number[], p: [number, number], fromIndex = 0): { km: number; index: number; h: number; offKm: number } {
  const kx = Math.cos(p[1] * RAD) * R_KM * RAD, ky = R_KM * RAD;
  let best = { km: km[fromIndex] ?? 0, index: fromIndex, h: path[fromIndex]?.[2] ?? 0, offKm: Infinity };
  for (let i = Math.max(0, fromIndex); i < path.length - 1; i++) {
    const ax = (path[i][0] - p[0]) * kx, ay = (path[i][1] - p[1]) * ky;
    const bx = (path[i + 1][0] - p[0]) * kx, by = (path[i + 1][1] - p[1]) * ky;
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
    const off = Math.hypot(ax + dx * t, ay + dy * t);
    if (off < best.offKm) best = { km: km[i] + (km[i + 1] - km[i]) * t, index: i, h: path[i][2] + (path[i + 1][2] - path[i][2]) * t, offKm: off };
  }
  return best;
}

/** Allège un tracé (Douglas-Peucker, tolérance en mètres) en gardant les changements de hauteur. */
export function simplifyPath(path: [number, number, number][], tolM = 4): [number, number, number][] {
  if (path.length <= 2) return path;
  const keep = new Uint8Array(path.length);
  keep[0] = keep[path.length - 1] = 1;
  for (let i = 1; i < path.length; i++) if (path[i][2] !== path[i - 1][2]) keep[i] = keep[i - 1] = 1;
  const lat0 = path[0][1] * RAD, kx = Math.cos(lat0) * R_KM * 1000 * RAD, ky = R_KM * 1000 * RAD;
  const stack: [number, number][] = [[0, path.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = path[a][0] * kx, ay = path[a][1] * ky, bx = path[b][0] * kx, by = path[b][1] * ky;
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let far = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((path[i][0] * kx - ax) * dy - (path[i][1] * ky - ay) * dx) / len;
      if (d > far) { far = d; idx = i; }
    }
    if (far > tolM && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return path.filter((_, i) => keep[i]);
}

/**
 * Ligne d'une relation : métro (« 7bis », « 14 »), RER (« rer-a ») ou Transilien (« tn-h »), avec son mode et son
 * nom affiché. null si la relation n'est d'aucun de ces réseaux (TER, Intercités…).
 */
export function lineInfo(tags: Record<string, string> = {}): { id: string; mode: LineMode; name: string } | null {
  if (tags.route === 'subway') {
    const id = lineId(tags);
    return id ? { id, mode: 'metro', name: `Ligne ${id}` } : null;
  }
  if (tags.route !== 'train') return null;
  const ref = String(tags.ref ?? '').trim().toUpperCase();
  const net = `${tags.network ?? ''} ${tags.name ?? ''}`;
  const rer = /^[A-E]$/.test(ref) && /RER/i.test(net) ? ref : (net.match(/\bRER\s+([A-E])\b/i)?.[1] ?? '').toUpperCase();
  if (rer) return { id: `rer-${rer.toLowerCase()}`, mode: 'rer', name: `RER ${rer}` };
  const tn = /^[HJKLNPRUV]$/.test(ref) && /Transilien|Ligne|Train/i.test(net) ? ref : (net.match(/\b(?:Transilien|Ligne|Train)\s+([HJKLNPRUV])\b/i)?.[1] ?? '').toUpperCase();
  if (tn) return { id: `tn-${tn.toLowerCase()}`, mode: 'transilien', name: `Ligne ${tn}` };
  return null;
}

/** Nom de ligne d'une relation : « 7bis », « 14 »… (étiquette ref, sinon chiffres du nom). */
export function lineId(tags: Record<string, string> = {}): string | null {
  const raw = (tags.ref || tags.name || '').toString();
  const m = raw.match(/(\d+\s*bis|\d+)/i);
  return m ? m[1].replace(/\s+/g, '').toLowerCase() : null;
}

const STOP_ROLES = new Set(['stop', 'stop_entry_only', 'stop_exit_only', 'stop_entry', 'stop_exit']);

/** Lit la réponse d'Overpass : lignes, missions (tracé + arrêts dans l'ordre) et stations regroupées par nom. */
export function parseOverpass(json: { elements?: OsmElement[] }, now = new Date()): MetroNetwork {
  const nodes = new Map<number, OsmNode>(), ways = new Map<number, OsmWay>(), rels: OsmRelation[] = [];
  for (const el of json.elements ?? []) {
    if (el.type === 'node') nodes.set(el.id, el);
    else if (el.type === 'way') ways.set(el.id, el);
    else if (el.type === 'relation' && (el.tags?.route === 'subway' || el.tags?.route === 'train')) rels.push(el);
  }
  const lines = new Map<string, MetroLine>();
  const seenRel = new Set<number>();
  for (const rel of rels) {
    if (seenRel.has(rel.id)) continue;
    seenRel.add(rel.id);
    const info = lineInfo(rel.tags);
    if (!info) continue;
    const id = info.id;
    const segs = (rel.members ?? [])
      .filter((m) => m.type === 'way' && (m.role === '' || m.role === 'forward' || m.role === 'backward'))
      .map((m) => ways.get(m.ref))
      .filter((w): w is OsmWay => Boolean(w?.geometry?.length))
      .map((w) => ({ coords: w.geometry!.map((g) => [g.lon, g.lat] as [number, number]), h: wayHeight(w.tags) }));
    const rawPath = joinWays(segs);
    if (rawPath.length < 2) continue;
    const path = simplifyPath(rawPath);
    const km = cumulativeKm(path);
    const stopNodes = (rel.members ?? [])
      .filter((m) => m.type === 'node' && STOP_ROLES.has(m.role))
      .map((m) => nodes.get(m.ref))
      .filter((n): n is OsmNode => Boolean(n));
    const stops: MetroStop[] = [];
    let from = 0;
    for (const n of stopNodes) {
      const name = n.tags?.name || n.tags?.['name:fr'];
      if (!name) continue;
      const pr = projectOnPath(path, km, [n.lon, n.lat], from);
      // Arrêt trop loin du tracé (données incohérentes) : ignoré.
      if (pr.offKm > 0.6) continue;
      // Même station deux fois de suite (quai et position d'arrêt) : gardée une fois.
      if (stops.length && stops.at(-1)!.name === name) continue;
      from = pr.index;
      stops.push({ id: `n${n.id}`, name, lon: n.lon, lat: n.lat, km: Math.round(pr.km * 1000) / 1000, h: Math.round(pr.h), ref: n.tags?.['ref:FR:STIF'] || n.tags?.['ref:FR:STIF:stop_id'] || undefined });
    }
    if (stops.length < 2) continue;
    // Tracé coupé au premier et au dernier arrêt (voies de garage au-delà).
    const a = stops[0].km, b = stops.at(-1)!.km;
    const cut: [number, number, number][] = [], cutKm: number[] = [];
    for (let i = 0; i < path.length; i++) if (km[i] >= a - 0.05 && km[i] <= b + 0.05) { cut.push(path[i]); cutKm.push(km[i] - a); }
    if (cut.length < 2) continue;
    const pattern: MetroPattern = {
      id: `r${rel.id}`, line: id, from: stops[0].name, to: stops.at(-1)!.name,
      lengthKm: Math.round((b - a) * 1000) / 1000,
      path: cut.map((p) => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6, p[2]]),
      pathKm: cutKm.map((k) => Math.round(k * 1000) / 1000),
      stops: stops.map((s) => ({ ...s, km: Math.round((s.km - a) * 1000) / 1000 })),
    };
    const line = lines.get(id) ?? { id, name: info.name, mode: info.mode, color: normColor(rel.tags?.colour) || LINE_COLORS[id] || '#888888', patterns: [] };
    line.patterns.push(pattern);
    lines.set(id, line);
  }
  // Stations : regroupées par nom (une station desservie par plusieurs lignes n'apparaît qu'une fois).
  const stations = new Map<string, MetroStation>();
  for (const line of lines.values()) {
    for (const p of line.patterns) {
      for (const s of p.stops) {
        const key = normName(s.name);
        const st = stations.get(key);
        if (st) { if (!st.lines.includes(line.id)) st.lines.push(line.id); st.ref ||= s.ref; }
        else stations.set(key, { id: key, name: s.name, lon: s.lon, lat: s.lat, h: s.h, lines: [line.id], ref: s.ref });
      }
    }
  }
  // Ordre : métro (1, 3bis… 18), puis RER (A à E), puis Transilien (H à V).
  const order = (id: string) => id.startsWith('rer-') ? 100 + id.charCodeAt(4) : id.startsWith('tn-') ? 200 + id.charCodeAt(3) : Number.parseFloat(id) + (id.includes('bis') ? 0.5 : 0);
  return {
    source: 'OpenStreetMap (ODbL) via Overpass',
    updatedAt: now.toISOString(),
    lines: [...lines.values()].sort((x, y) => order(x.id) - order(y.id)),
    stations: [...stations.values()].map((s) => ({ ...s, lines: s.lines.sort((x, y) => order(x) - order(y)) })),
  };
}

/** Couleur CSS normalisée (#RRGGBB) ou null. */
export function normColor(c?: string): string | null {
  if (!c) return null;
  const s = c.trim();
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : /^#[0-9a-f]{3}$/i.test(s) ? `#${s.slice(1).split('').map((x) => x + x).join('')}`.toUpperCase() : null;
}

/** Clé d'une station : nom sans accents, sans casse ni ponctuation. */
export function normName(n: string): string {
  return n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Prochains passages en temps réel (PRIM, format SIRI Lite) : [{ line, destination, at (ISO) }], triés. */
export function parsePassages(json: any, max = 8): { line: string; destination: string; at: string }[] {
  const visits = json?.Siri?.ServiceDelivery?.StopMonitoringDelivery?.[0]?.MonitoredStopVisit ?? [];
  const out: { line: string; destination: string; at: string }[] = [];
  for (const v of visits) {
    const j = v?.MonitoredVehicleJourney ?? {};
    const call = j.MonitoredCall ?? {};
    const at = call.ExpectedDepartureTime || call.ExpectedArrivalTime || call.AimedDepartureTime;
    if (!at) continue;
    const line = String(j.LineRef?.value ?? j.LineRef ?? '').replace(/^STIF:Line::|:$/g, '');
    const destination = j.DestinationName?.[0]?.value ?? j.DirectionName?.[0]?.value ?? '';
    out.push({ line, destination, at });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, max);
}

/* ---------------------------------------------------------------------------------------------------------------
 * Temps réel sans clé : API REST RATP communautaire (api-ratp.pierre-grimaud.fr, v4), qui relaie les horaires en
 * direct de la RATP. Pas de compte ni de clé ; service bénévole, donc sans garantie : en cas de panne, l'app retombe
 * sur les horaires théoriques.
 * ------------------------------------------------------------------------------------------------------------- */

/** Code d'une ligne pour l'API RATP : 3bis → 3b, 7bis → 7b, rer-a → A. */
export function ratpLineCode(id: string): string {
  const s = String(id).toLowerCase();
  return s.startsWith('rer-') ? s.slice(4).toUpperCase() : s.replace(/bis$/, 'b');
}

/** Type de ligne pour l'API RATP (« metros », « rers »), ou null (Transilien : pas couvert par l'API RATP). */
export function ratpLineType(id: string): 'metros' | 'rers' | null {
  const s = String(id).toLowerCase();
  if (s.startsWith('rer-')) return 'rers';
  if (s.startsWith('tn-')) return null;
  return /^\d/.test(s) ? 'metros' : null;
}

/** Slug RATP d'une station (« Châtelet » dans la liste [{ name, slug }] d'une ligne), ou null. */
export function matchRatpStation(name: string, list: { name?: string; slug?: string }[]): string | null {
  const key = normName(name);
  const keyOf = (s: { name?: string; slug?: string }) => normName(s.name || String(s.slug ?? '').replace(/\+/g, ' '));
  const exact = list.find((s) => keyOf(s) === key);
  if (exact?.slug) return exact.slug;
  // Noms un peu différents (« Charles de Gaulle - Étoile » / « Charles de Gaulle Etoile ») : sans tirets ni mots courts.
  const loose = (k: string) => k.split('-').filter((w) => w.length > 2).join('');
  const near = list.find((s) => loose(keyOf(s)) === loose(key)) ?? list.find((s) => { const a = loose(keyOf(s)), b = loose(key); return a.length > 4 && b.length > 4 && (a.startsWith(b) || b.startsWith(a)); });
  return near?.slug ?? null;
}

/** Message RATP → minutes avant le passage (« 3 mn » → 3, « A l'approche » / « A quai » → 0), ou null. */
export function ratpMinutes(message: string): number | null {
  const m = String(message ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const n = m.match(/(\d+)\s*mn/);
  if (n) return Number(n[1]);
  if (/approche|quai/.test(m)) return 0;
  return null;
}

/** Prochains passages RATP d'une ligne à une station → [{ line, destination, at (ISO) }], triés. */
export function parseRatpSchedules(json: any, line: string, nowMs: number): { line: string; destination: string; at: string }[] {
  const out: { line: string; destination: string; at: string }[] = [];
  for (const s of json?.result?.schedules ?? []) {
    const min = ratpMinutes(s?.message);
    if (min === null || !s?.destination) continue;
    out.push({ line, destination: String(s.destination), at: new Date(nowMs + min * 60_000).toISOString() });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
