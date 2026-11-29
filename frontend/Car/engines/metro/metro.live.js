/**
 * Horaires de passage, sans aucune clé d'API :
 *  - calculés ici pour toutes les lignes (métro, RER, Transilien) : grille de départs de chaque mission (fréquence de
 *    l'heure) + temps de parcours théorique jusqu'à la station (profil de marche, arrêts) → heures de passage ;
 *  - en direct quand l'API RATP communautaire répond (métro et RER, GET /api/v1/metro/passages/:station) : ces lignes
 *    prennent alors les heures annoncées, et les rames du globe sont recalées dessus.
 *
 * Recalage : la RATP ne publie pas la position GPS des rames. Pour une mission dont on connaît la prochaine arrivée
 * réelle à une station, on en déduit l'heure de départ de la rame au terminus (arrivée réelle − temps de parcours
 * théorique jusqu'à cette station), puis on décale toute la grille des départs de la mission d'autant : les rames
 * de cette mission passent alors à la station aux heures annoncées. Le recalage expire au bout de 15 minutes.
 */
import { headwayS, lineLabel, profileOf, serviceDay, stationLinesOf, timetable } from './metro.motion.js';

/** Durée de validité d'un recalage (ms). */
export const LIVE_TTL_MS = 15 * 60_000;

/** Clé d'une station (même règle que le serveur) : « Châtelet » → « chatelet ». */
export function stationKey(name) {
  return String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Deux noms de terminus désignent-ils la même station (« La Defense » / « La Défense (Grande Arche) ») ? */
export function sameTerminus(a, b) {
  const x = stationKey(a), y = stationKey(b);
  return Boolean(x && y) && (x === y || x.startsWith(y) || y.startsWith(x));
}

/** Minutes avant un passage (arrondi, jamais négatif). */
export const minutesUntil = (atIso, nowMs) => Math.max(0, Math.round((Date.parse(atIso) - nowMs) / 60_000));

/**
 * Décalages des grilles de départ à partir des passages d'une station.
 * @param patterns [{ line, pat: { id, to, stops: [{ name }] }, tt: { arr } }]
 * @param key clé de la station ; items [{ line, destination, at }] ; nowMs l'heure
 * @returns Map id de mission → { offsetS, until }
 */
export function liveOffsets(patterns, key, items, nowMs) {
  const out = new Map();
  const sorted = [...items].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  for (const { line, pat, tt } of patterns) {
    const i = pat.stops.findIndex((s) => stationKey(s.name) === key);
    // Station absente de la mission, ou terminus d'arrivée (aucune rame n'en repart dans ce sens).
    if (i < 0 || i === pat.stops.length - 1) continue;
    // Ligne du passage : la même (ou inconnue : la destination suffit).
    const item = sorted.find((it) => (!it.line || String(it.line).toLowerCase() === String(line).toLowerCase()) && sameTerminus(it.destination, pat.to));
    if (!item) continue;
    const at = Date.parse(item.at);
    if (!Number.isFinite(at)) continue;
    const h = headwayS(line, at);
    const dep = serviceDay(at).serviceS - tt.arr[i];
    out.set(pat.id, { offsetS: ((dep % h) + h) % h, until: nowMs + LIVE_TTL_MS });
  }
  return out;
}

/** Missions d'un réseau prêtes au calcul ({ line, pat, tt }), gardées par réseau. */
const PREPARED = new WeakMap();
export function preparePatterns(network) {
  let list = PREPARED.get(network);
  if (!list) {
    list = [];
    const linesAt = stationLinesOf(network);
    for (const line of network?.lines ?? []) {
      const p = profileOf(line.id);
      for (const pat of line.patterns) list.push({ line: line.id, pat, tt: timetable(pat.stops, p, linesAt) });
    }
    PREPARED.set(network, list);
  }
  return list;
}

/**
 * Prochains passages calculés à une station, pour toutes les missions qui y passent : départs du terminus toutes les
 * `headwayS` secondes (décalés du recalage en direct s'il existe), plus le temps de parcours jusqu'à la station.
 * @param patterns [{ line, pat, tt }] ; key clé de la station ; ms l'heure ; offsets Map id → { offsetS, until }
 * @returns [{ line, destination, at (ISO), calc: true }], triés, `max` au plus (deux par mission).
 */
export function calcPassages(patterns, key, ms, { offsets = null, perPattern = 2, max = 8 } = {}) {
  const svc = serviceDay(ms);
  const out = [];
  if (svc.serviceS < 0) return out;
  for (const { line, pat, tt } of patterns) {
    const i = pat.stops.findIndex((s) => stationKey(s.name) === key);
    if (i < 0 || i === pat.stops.length - 1) continue;
    const h = headwayS(line, ms);
    const live = offsets?.get(pat.id);
    const off = live && live.until > ms ? live.offsetS : 0;
    // Premier départ dont la rame n'est pas encore passée à la station.
    let k = Math.max(0, Math.ceil((svc.serviceS - tt.arr[i] - off) / h));
    for (let n = 0; n < perPattern; n++, k++) {
      const dep = off + k * h;
      if (dep > svc.endS) break;
      const t = dep + tt.arr[i];
      out.push({ line, destination: pat.to, at: new Date(ms + (t - svc.serviceS) * 1000).toISOString(), calc: true });
    }
  }
  return dedupe(out).slice(0, max);
}

/** Même ligne, même destination, même minute : un seul passage (missions en double dans OpenStreetMap). */
function dedupe(items) {
  const seen = new Set();
  return items.sort((a, b) => a.at.localeCompare(b.at)).filter((it) => {
    const k = `${it.line}|${stationKey(it.destination)}|${it.at.slice(0, 16)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Passages en direct pour les lignes qui en ont, calculés pour les autres. */
export function mergePassages(live, calc, max = 8) {
  const liveLines = new Set((live ?? []).map((it) => String(it.line).toLowerCase()));
  return dedupe([...(live ?? []), ...(calc ?? []).filter((it) => !liveLines.has(String(it.line).toLowerCase()))]).slice(0, max);
}

/** Texte du panneau d'une station : nom, puis une ligne par passage (« M1 → La Défense · 2 min », « ≈ » si calculé). */
export function boardText(name, items, nowMs) {
  if (!items?.length) return `${name}\nPlus de passage (service terminé)`;
  const live = items.some((it) => !it.calc), calc = items.some((it) => it.calc);
  const head = `${name} — ${live && calc ? 'en direct et calculés (≈)' : live ? 'en direct' : 'horaires calculés'}`;
  const rows = items.slice(0, 6).map((it) => {
    const m = minutesUntil(it.at, nowMs);
    const line = it.line ? `${lineLabel(it.line)} ` : '';
    return `${line}→ ${it.destination} · ${it.calc ? '≈ ' : ''}${m === 0 ? (it.calc ? '0 min' : 'à quai') : `${m} min`}`;
  });
  return [head, ...rows].join('\n');
}
