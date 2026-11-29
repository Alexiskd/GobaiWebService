/**
 * Temps réel du métro (sans clé) : prochains passages d'une station (GET /api/v1/metro/passages/:station, PRIM si la
 * clé est réglée sur le serveur, sinon API RATP communautaire) et recalage des rames du globe sur ces passages.
 *
 * Recalage : la RATP ne publie pas la position GPS des rames. Pour une mission dont on connaît la prochaine arrivée
 * réelle à une station, on en déduit l'heure de départ de la rame au terminus (arrivée réelle − temps de parcours
 * théorique jusqu'à cette station), puis on décale toute la grille des départs de la mission d'autant : les rames
 * de cette mission passent alors à la station aux heures annoncées. Le recalage expire au bout de 15 minutes.
 */
import { headwayS, lineLabel, serviceDay } from './metro.motion.js';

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
    // Ligne du passage : la même, ou inconnue (code PRIM « C01374 » : la destination suffit).
    const item = sorted.find((it) => (!it.line || /^C\d/i.test(it.line) || String(it.line).toLowerCase() === String(line).toLowerCase()) && sameTerminus(it.destination, pat.to));
    if (!item) continue;
    const at = Date.parse(item.at);
    if (!Number.isFinite(at)) continue;
    const h = headwayS(line, at);
    const dep = serviceDay(at).serviceS - tt.arr[i];
    out.set(pat.id, { offsetS: ((dep % h) + h) % h, until: nowMs + LIVE_TTL_MS });
  }
  return out;
}

/** Texte du panneau d'une station : nom, puis une ligne par passage (« M1 → La Défense · 2 min »). */
export function boardText(name, items, nowMs, source) {
  const head = `${name} — ${source === 'prim' ? 'temps réel IDFM' : 'temps réel RATP'}`;
  if (!items?.length) return `${name}\nPas de passage en direct (horaires théoriques)`;
  const rows = items.slice(0, 6).map((it) => {
    const m = minutesUntil(it.at, nowMs);
    const line = it.line && !/^C\d/i.test(it.line) ? `${lineLabel(it.line)} ` : '';
    return `${line}→ ${it.destination} · ${m === 0 ? 'à quai' : `${m} min`}`;
  });
  return [head, ...rows].join('\n');
}
