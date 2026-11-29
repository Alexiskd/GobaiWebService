/**
 * API de position et de temps de trajet (backend `/position`) : les sites Apollo, puis la durée d'un trajet A → B.
 *
 * Temps de trajet : le serveur renvoie une durée, sans tracé. Itinéraire : des étapes (un moyen de locomotion chacune). Terre ↔ site Apollo : 3 jours fixés par le serveur, sans clé. Tous les
 * autres trajets : estimés par le modèle de l'utilisateur (Claude ou Mistral) avec SA clé, envoyée dans l'en-tête
 * `X-Assistant-Key` comme pour l'assistant. Les refus arrivent typés (`AssistantError.code`, voir assistant.jsx).
 */
import { get, post } from './client.jsx';
import { callWithKey } from './assistant.jsx';

/** Sites d'alunissage Apollo : { items: [{ id, name, lat, lon, info }] }. */
export const fetchMoonSites = (signal) => get('/position/lune', { signal });

/**
 * Durée du trajet entre deux positions { body: 'earth' | 'moon', lat, lon, name? }.
 * Renvoie { source: 'fixe' | 'ia', durationMinutes, mode, summary, distanceKm, distanceKind, provider?, model? }.
 * `key` peut être vide : le trajet fixé Terre ↔ Apollo n'en a pas besoin ; sinon le serveur répond 401 `invalid_key`.
 */
export const computeTrip = (provider, key, a, b, signal) => callWithKey('position/trajet', { provider, key, body: { a, b }, signal });

/**
 * Itinéraire entre deux lieux de la Terre, découpé en étapes par le modèle de l'utilisateur (sa clé, obligatoire).
 * Renvoie { summary, totalMinutes, totalKm, segments: [{ index, mode, modeLabel, category: 'sol' | 'vol', label, from, to,
 * waypoints, minutes, km, altitudeKm? }], provider, model }. Le moteur de chaque `mode` le modélise (Engine/ItineraireEngine).
 */
export const computeItinerary = (provider, key, a, b, signal) => callWithKey('position/itineraire', { provider, key, body: { a, b }, signal });

/**
 * Vols et trains entre deux lieux de la Terre { body: 'earth', lat, lon, name? }, pour une date (AAAA-MM-JJ, facultative).
 * Sans clé de l'utilisateur : le serveur utilise les siennes. Renvoie { date, flights, trains } ; chacun vaut
 * { status: 'ok', offers, source, note? } ou { status: 'non-configure' | 'aucun' | 'erreur', message, source }.
 */
export const fetchTickets = (a, b, date, signal) => post('/position/billets', { a, b, ...(date ? { date } : {}) }, { signal });

/** Réseau du métro de Paris (lignes, tracés avec tunnels, stations dans l'ordre) : gardé pour la session. */
let metroNetwork = null;
/** Garde du réseau dans le navigateur (Cache API) : 24 heures, pour un chargement instantané aux visites suivantes. */
const NETWORK_CACHE = 'gobai-metro-v2';
const NETWORK_KEY = '/__gobai/metro-reseau.json';
const NETWORK_TTL_MS = 24 * 3600 * 1000;
async function readSavedNetwork() {
  try {
    const cache = await globalThis.caches?.open(NETWORK_CACHE);
    const res = await cache?.match(NETWORK_KEY);
    if (!res || Date.now() - Number(res.headers.get('x-saved-at') || 0) > NETWORK_TTL_MS) return null;
    const net = await res.json();
    return net?.lines?.length ? net : null;
  } catch { return null; }
}
async function saveNetwork(net) {
  try {
    const cache = await globalThis.caches?.open(NETWORK_CACHE);
    await cache?.put(NETWORK_KEY, new Response(JSON.stringify(net), { headers: { 'Content-Type': 'application/json', 'x-saved-at': String(Date.now()) } }));
  } catch { /* stockage refusé : le réseau reste en mémoire pour la session */ }
}
/** Kilomètres cumulés des tracés (le serveur ne les envoie pas, pour alléger le réseau). */
function withPathKm(net) {
  const rad = Math.PI / 180;
  for (const line of net?.lines ?? []) {
    for (const pat of line.patterns ?? []) {
      if (Array.isArray(pat.pathKm) && pat.pathKm.length === pat.path.length) continue;
      const km = [0];
      for (let i = 1; i < pat.path.length; i++) {
        const [lo1, la1] = pat.path[i - 1], [lo2, la2] = pat.path[i];
        const dLat = (la2 - la1) * rad, dLon = (lo2 - lo1) * rad;
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin(dLon / 2) ** 2;
        km.push(km[i - 1] + 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h))));
      }
      pat.pathKm = km;
    }
  }
  return net;
}
/** Réseau du métro, du RER et du Transilien : gardé dans le navigateur 24 h, sinon demandé au serveur (compressé). */
export const fetchMetroNetwork = (signal) => (metroNetwork ??= (async () => {
  const saved = await readSavedNetwork();
  if (saved) return withPathKm(saved);
  const net = withPathKm(await get('/metro/reseau', { signal, noCopy: true }));
  if (net?.lines?.length) saveNetwork(net);
  return net;
})().catch((e) => { metroNetwork = null; throw e; }));
/** Lance la lecture du réseau en arrière-plan (barre d'itinéraire ouverte, approche de Paris). */
export const prefetchMetroNetwork = () => { fetchMetroNetwork().catch(() => {}); };
/** Prochains passages en temps réel d'une station (identifiant IDFM) : { realtime, items: [{ line, destination, at }] }. */
export const fetchMetroPassages = (ref, signal) => get(`/metro/passages/${encodeURIComponent(ref)}`, { signal });
/** Trajet le plus rapide par la route (profil 'pied', 'velo' ou 'voiture'), via le serveur (OSRM, sans clé). */
export const fetchRoad = (profile, a, b, signal) => get(`/metro/trajet?mode=${encodeURIComponent(profile)}&de=${a.lat.toFixed(6)},${a.lon.toFixed(6)}&a=${b.lat.toFixed(6)},${b.lon.toFixed(6)}`, { signal });
