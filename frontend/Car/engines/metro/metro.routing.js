/**
 * Itinéraire en métro entre deux lieux de Paris, calculé dans le navigateur (aucune clé, aucun modèle d'IA) :
 * marche jusqu'à une station proche, une ou plusieurs lignes (temps de roulage de metro.motion.js, arrêts compris),
 * correspondances (4 minutes), marche jusqu'à l'arrivée. Recherche du plus court chemin en temps (Dijkstra) sur les
 * couples (station, ligne). Le résultat a la forme d'un itinéraire de Engine/ItineraireEngine (étapes `marche` et
 * `metro`) : la fenêtre Trajet l'affiche et l'anime comme les autres.
 */
import { stationKey } from './metro.live.js';
import { dwellAt, headwayS, hopDistanceAt, hopTimeS, lineLabel, profileOf, stationLinesOf } from './metro.motion.js';

/** Marche : 4,5 km/h, distances à vol d'oiseau allongées de 30 % (rues). */
export const WALK_KMH = 4.5;
export const WALK_DETOUR = 1.3;
/** Correspondance entre deux lignes (couloirs et attente), en secondes. */
export const TRANSFER_S = 240;
/** Distance maximale à pied jusqu'à une station (km). */
export const MAX_WALK_KM = 1.5;

const RAD = Math.PI / 180;
/** Distance (km) entre deux points { lat, lon }. */
export function distKm(a, b) {
  const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(s)));
}
const walkS = (km) => ((km * WALK_DETOUR) / WALK_KMH) * 3600;

/** Le lieu est-il dans la zone du métro (à moins de MAX_WALK_KM d'une station) ? */
export function nearMetro(network, p) {
  return Boolean(network?.stations?.some((s) => distKm(p, s) <= MAX_WALK_KM));
}

/** Graphe : arcs entre arrêts consécutifs de chaque mission (temps de roulage + arrêt), par ligne. */
export function buildGraph(network) {
  const edges = new Map(); // clé de nœud « station|ligne » → [{ to, s, pattern, i }]
  const add = (k, e) => { const l = edges.get(k); if (l) l.push(e); else edges.set(k, [e]); };
  const key = (name, line) => `${norm(name)}|${line}`;
  const linesAt = stationLinesOf(network);
  for (const line of network.lines) {
    const p = profileOf(line.id);
    for (const pat of line.patterns) {
      for (let i = 0; i < pat.stops.length - 1; i++) {
        const a = pat.stops[i], b = pat.stops[i + 1];
        // Roulage, puis arrêt à la station d'arrivée (plus long dans les grandes correspondances).
        const s = hopTimeS(Math.max(0, (b.km - a.km) * 1000), p) + dwellAt(b, p, linesAt);
        add(key(a.name, line.id), { to: key(b.name, line.id), s, line: line.id, pattern: pat, i });
      }
    }
  }
  return { edges, key };
}

const norm = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** File de priorité minimale (tas binaire) pour Dijkstra. */
class Heap {
  constructor() { this.a = []; }
  push(x) { const a = this.a; a.push(x); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
  get size() { return this.a.length; }
}

/**
 * Plus court trajet en temps de `a` à `b` ({ lat, lon, name? }) à l'instant `ms` (fréquences de cet instant).
 * Renvoie un itinéraire au format ItineraireEngine, ou null si aucun des deux lieux n'est près du métro.
 */
/** Graphe d'un réseau, construit une seule fois (des milliers d'arcs avec le RER et le Transilien). */
const GRAPHS = new WeakMap();
export function graphOf(network) {
  let g = GRAPHS.get(network);
  if (!g) { g = buildGraph(network); GRAPHS.set(network, g); }
  return g;
}

// `banned` : lignes à ne pas emprunter (Set d'identifiants), pour chercher d'autres trajets ; null = toutes permises.
export function routeMetro(network, a, b, ms = Date.now(), graph = graphOf(network), banned = null) {
  const stations = network.stations;
  const starts = stations.map((s) => ({ s, km: distKm(a, s) })).filter((x) => x.km <= MAX_WALK_KM);
  const ends = new Map(stations.map((s) => [norm(s.name), distKm(s, b)]).filter(([, km]) => km <= MAX_WALK_KM));
  if (!starts.length || !ends.size) return null;
  const walkDirectKm = distKm(a, b);
  const { edges, key } = graph;
  const best = new Map(), prev = new Map(), heap = new Heap();
  // Départ : marche jusqu'à la station, puis attente d'une demi-fréquence de la ligne.
  for (const { s, km } of starts) {
    for (const line of s.lines) {
      // Ligne écartée : on n'y monte pas.
      if (banned?.has(line)) continue;
      const k = key(s.name, line);
      const t = walkS(km) + headwayS(line, ms) / 2;
      if (t < (best.get(k) ?? Infinity)) { best.set(k, t); prev.set(k, { start: s, walkKm: km }); heap.push([t, k]); }
    }
  }
  // Correspondances : toutes les lignes d'une même station (par nom).
  const linesAt = new Map(stations.map((s) => [norm(s.name), s.lines]));
  let arrival = null;
  while (heap.size) {
    const [t, k] = heap.pop();
    if (t > (best.get(k) ?? Infinity)) continue;
    const [st, line] = k.split('|');
    // Arrivée : marche jusqu'à B.
    if (ends.has(st)) {
      const total = t + walkS(ends.get(st));
      if (!arrival || total < arrival.total) arrival = { total, k };
    }
    if (arrival && t > arrival.total) break;
    for (const e of edges.get(k) ?? []) {
      // Arc d'une ligne écartée : ignoré.
      if (banned?.has(e.line)) continue;
      const nt = t + e.s;
      if (nt < (best.get(e.to) ?? Infinity)) { best.set(e.to, nt); prev.set(e.to, { from: k, edge: e }); heap.push([nt, e.to]); }
    }
    for (const other of linesAt.get(st) ?? []) {
      // Pas de correspondance vers la même ligne ni vers une ligne écartée.
      if (other === line || banned?.has(other)) continue;
      const k2 = `${st}|${other}`, nt = t + TRANSFER_S + headwayS(other, ms) / 2;
      if (nt < (best.get(k2) ?? Infinity)) { best.set(k2, nt); prev.set(k2, { from: k, transfer: true }); heap.push([nt, k2]); }
    }
  }
  // À pied plus rapide (ou aucun chemin) : marche seule.
  if (!arrival || walkS(walkDirectKm) <= arrival.total) {
    return {
      summary: `À pied, plus rapide que le métro : ${Math.round(walkS(walkDirectKm) / 60)} min.`,
      source: 'metro-local',
      segments: [walkSegment(0, a, b, 'Marche jusqu’à l’arrivée')],
    };
  }
  // Remonte le chemin : arcs regroupés par ligne et par mission (une étape par trajet dans une rame).
  const chain = [];
  let k = arrival.k, startInfo = null;
  while (k) {
    const p = prev.get(k);
    if (!p) break;
    if (p.start) { startInfo = p; break; }
    chain.unshift({ k, ...p });
    k = p.from;
  }
  const rides = [];
  for (const step of chain) {
    if (step.transfer) { rides.push({ transfer: true }); continue; }
    const last = rides[rides.length - 1];
    if (last && !last.transfer && last.pattern === step.edge.pattern && last.toIndex === step.edge.i) { last.toIndex = step.edge.i + 1; last.s += step.edge.s; }
    else rides.push({ line: step.edge.line, pattern: step.edge.pattern, fromIndex: step.edge.i, toIndex: step.edge.i + 1, s: step.edge.s });
  }
  const segments = [];
  const firstRide = rides.find((r) => !r.transfer);
  const firstStop = firstRide.pattern.stops[firstRide.fromIndex];
  segments.push(walkSegment(0, a, firstStop, `Marche jusqu’à ${firstStop.name}`, startInfo?.walkKm));
  let waitNext = true;
  for (const r of rides) {
    if (r.transfer) { waitNext = true; continue; }
    const line = network.lines.find((l) => l.id === r.line);
    const wait = waitNext ? headwayS(r.line, ms) / 2 : 0;
    segments.push(rideSegment(segments.length, line, r, wait, ms, stationLinesOf(network)));
    if (waitNext && segments.length > 2) segments[segments.length - 1].transferBefore = true;
    waitNext = false;
  }
  const lastRide = [...rides].reverse().find((r) => !r.transfer);
  const lastStop = lastRide.pattern.stops[lastRide.toIndex];
  segments.push(walkSegment(segments.length, lastStop, b, `Marche jusqu’à l’arrivée`));
  const total = segments.reduce((n, s) => n + s.minutes, 0);
  const nLines = segments.filter((s) => s.mode === 'metro').length;
  return {
    summary: `Métro : ${Math.round(total)} min, ${nLines} ligne${nLines > 1 ? 's' : ''}${nLines > 1 ? `, ${nLines - 1} correspondance${nLines > 2 ? 's' : ''}` : ''}. Calcul local, horaires théoriques.`,
    source: 'metro-local',
    totalMinutes: total,
    segments,
  };
}

function walkSegment(index, from, to, label, km = distKm(from, to)) {
  const minutes = Math.max(1, walkS(km) / 60);
  return { index, mode: 'marche', category: 'sol', modeLabel: 'Marche', label, from: { lat: from.lat, lon: from.lon }, to: { lat: to.lat, lon: to.lon }, waypoints: [], minutes, km: km * WALK_DETOUR };
}

/**
 * Étape en métro : tracé réel de la mission entre les deux stations, arrêts intermédiaires, durée (attente + roulage
 * + arrêts), et courbe temps → distance (`ease`) pour que l'animation accélère et freine à chaque station.
 */
function rideSegment(index, line, ride, waitS, ms, linesAt = null) {
  const p = profileOf(line.id), pat = ride.pattern;
  const stops = pat.stops.slice(ride.fromIndex, ride.toIndex + 1);
  const k0 = stops[0].km, k1 = stops[stops.length - 1].km;
  // Tracé entre les deux stations.
  const pts = [];
  for (let i = 0; i < pat.path.length; i++) if (pat.pathKm[i] >= k0 && pat.pathKm[i] <= k1) pts.push({ lat: pat.path[i][1], lon: pat.path[i][0], h: pat.path[i][2] });
  // Courbe temps → distance : profil trapézoïdal entre chaque paire de stations, palier pendant chaque arrêt.
  const marks = [[0, 0]];
  let t = 0;
  const lenKm = Math.max(1e-6, k1 - k0);
  for (let i = 0; i < stops.length - 1; i++) {
    const dM = (stops[i + 1].km - stops[i].km) * 1000, T = hopTimeS(dM, p);
    for (let s = 1; s <= 8; s++) {
      const tt = (T * s) / 8;
      // Distance parcourue (même profil que les rames de la carte).
      marks.push([t + tt, (stops[i].km - k0 + hopDistanceAt(dM, tt, p) / 1000) / lenKm]);
    }
    t += T;
    if (i < stops.length - 2) { t += dwellAt(stops[i + 1], p, linesAt); marks.push([t, (stops[i + 1].km - k0) / lenKm]); }
  }
  const ease = marks.map(([tm, d]) => [tm / t, Math.min(1, Math.max(0, d))]);
  const minutes = (waitS + t) / 60;
  const n = stops.length - 1;
  return {
    index, mode: 'metro', category: 'sol', modeLabel: line.mode === 'rer' || line.mode === 'transilien' ? (line.name || lineLabel(line.id)) : `Métro ${line.id}`, color: line.color,
    label: `${stops[0].name} → ${stops[stops.length - 1].name} · direction ${pat.to} · ${n} arrêt${n > 1 ? 's' : ''}${waitS ? ` · attente ≈ ${Math.round(waitS / 60)} min` : ''}`,
    // Hauteur de chaque point (m, négative en tunnel) : le tracé de la carte montre les parties souterraines en translucide.
    from: { lat: stops[0].lat, lon: stops[0].lon, h: stops[0].h }, to: { lat: stops[n].lat, lon: stops[n].lon, h: stops[n].h },
    waypoints: pts.length >= 2 ? pts.slice(1, -1) : [],
    stops: stops.map((s) => ({ lat: s.lat, lon: s.lon, name: s.name })),
    boardStation: stationKey(stops[0].name), boardName: stops[0].name, line: line.id,
    // Mission et partie empruntée (km sur son tracé) : la carte n'affiche que cette partie et ses rames.
    patternId: pat.id, fromKm: k0, toKm: k1,
    minutes, km: k1 - k0, ease,
    speedKmh: Math.round(((k1 - k0) / (t / 3600)) * 10) / 10,
  };
}

/** Nombre de recherches le plus grand pour trouver les autres trajets (chacune est un plus court chemin complet). */
const MAX_ALTERNATIVE_RUNS = 12;

/** Signature d'un trajet en transports : lignes empruntées, avec la station de montée et celle de descente. */
const transitSignature = (it) => it.segments.filter((s) => s.mode === 'metro')
  .map((s) => `${s.line}:${s.boardStation}:${s.stops?.[s.stops.length - 1]?.name ?? ''}`).join('>');

/**
 * Plusieurs trajets en transports de `a` à `b`, du plus court au plus long en durée (au plus `max`).
 * Le premier est le plus court (routeMetro). Les suivants sont cherchés en écartant, tour à tour, chaque ligne des
 * trajets déjà trouvés (puis deux lignes, etc.) : chaque trajet rendu est donc le plus court sans ces lignes-là.
 * Les trajets identiques et ceux où la marche seule est plus rapide sont retirés. Liste vide hors de la zone du réseau.
 */
export function routeMetroAlternatives(network, a, b, ms = Date.now(), max = 4) {
  // Trajets trouvés, par signature (pas de doublon).
  const found = new Map();
  // Ensembles de lignes écartées déjà essayés, et file de ceux à essayer (le premier : aucune ligne écartée).
  const tried = new Set(['']);
  const queue = [new Set()];
  const graph = graphOf(network);
  // Tant qu'il reste des essais, dans la limite fixée, et que l'on n'a pas assez de trajets parmi lesquels choisir.
  for (let runs = 0; queue.length && runs < MAX_ALTERNATIVE_RUNS && found.size < max * 2; runs++) {
    const banned = queue.shift();
    const it = routeMetro(network, a, b, ms, graph, banned);
    // Lignes empruntées par ce trajet ; aucune : hors zone ou marche plus rapide, rien à garder.
    const lines = [...new Set((it?.segments ?? []).filter((s) => s.mode === 'metro').map((s) => s.line))];
    if (!lines.length) continue;
    const sig = transitSignature(it);
    if (!found.has(sig)) found.set(sig, it);
    // Prochains essais : le même ensemble, plus une ligne de ce trajet.
    for (const line of lines) {
      const next = new Set(banned).add(line);
      const id = [...next].sort().join(',');
      if (!tried.has(id)) { tried.add(id); queue.push(next); }
    }
  }
  // Du plus court au plus long, au plus `max`.
  return [...found.values()].sort((x, y) => x.totalMinutes - y.totalMinutes).slice(0, Math.max(1, max));
}
