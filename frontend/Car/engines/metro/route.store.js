/**
 * Trajet affiché sur la carte : le dernier itinéraire calculé dans la barre d'itinéraire (Trajet.jsx), lu par le
 * calque du tracé sur le globe de la Terre (route.layer.js) et par la scène (cadrage de la caméra sur le trajet).
 * Simple magasin : `setRoute(itinéraire | null, { focus })`, `getRoute()`, `subscribeRoute(fn)`.
 */
let current = null;
let version = 0;
const listeners = new Set();

/** Pose (ou efface, avec null) le trajet de la carte ; `focus` : cadrer la caméra dessus. */
export function setRoute(itinerary, { focus = false } = {}) {
  current = itinerary && Array.isArray(itinerary.segments) && itinerary.segments.length ? itinerary : null;
  version++;
  for (const fn of listeners) { try { fn(current, { focus: focus && Boolean(current), version }); } catch { /* abonné défaillant */ } }
}

/** Trajet affiché, ou null. */
export const getRoute = () => current;

/** Abonnement aux changements ; renvoie la fonction de désabonnement. */
export function subscribeRoute(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Points [{ lat, lon }] d'une étape : départ, points de passage, arrivée. */
export function segmentPoints(seg) {
  const ok = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
  return [seg?.from, ...(Array.isArray(seg?.waypoints) ? seg.waypoints : []), seg?.to].filter(ok);
}

/**
 * Découpe les points d'une étape en parties souterraines (hauteur < 0, tunnel) et en parties au sol ou en viaduc :
 * [{ under, pts }], chaque partie reprenant le dernier point de la précédente (tracé continu).
 */
export function splitUnderground(pts) {
  const runs = [];
  for (const p of pts) {
    const under = Number.isFinite(p.h) && p.h < 0;
    const last = runs[runs.length - 1];
    if (last && last.under === under) last.pts.push(p);
    else runs.push({ under, pts: last ? [last.pts[last.pts.length - 1], p] : [p] });
  }
  return runs.filter((r) => r.pts.length >= 2);
}

/**
 * Distances (m) jusqu'où les repères et les noms « Départ » et « Arrivée » d'un trajet sont affichés, d'après la
 * distance `spanM` entre ses deux bouts. Les noms restent lisibles tant que les deux bouts sont écartés d'une
 * soixantaine de pixels à l'écran, soit jusqu'à environ 17 fois leur écart en altitude (au moins 3 km, pour un trajet
 * très court). Les repères, plus petits, restent visibles 20 fois plus loin (au plus 3 000 km : au-delà, la Terre
 * entière tient à l'écran).
 */
export function routeLabelRanges(spanM) {
  const span = Number.isFinite(spanM) && spanM > 0 ? spanM : 0;
  const labelsM = Math.max(3_000, span * 17);
  return { labelsM, marksM: Math.min(3_000_000, Math.max(60_000, labelsM * 20)) };
}

/**
 * Cadrage d'un trajet : centre (lat, lon) et altitude de caméra (m) pour le voir en entier (≈ 1,6 × sa plus grande
 * étendue, entre 1,5 km et 4 000 km).
 */
export function routeFrame(itinerary) {
  const pts = (itinerary?.segments ?? []).flatMap(segmentPoints);
  if (!pts.length) return null;
  let s = 90, n = -90, w = 180, e = -180;
  for (const p of pts) { s = Math.min(s, p.lat); n = Math.max(n, p.lat); w = Math.min(w, p.lon); e = Math.max(e, p.lon); }
  const lat = (s + n) / 2, lon = (w + e) / 2;
  const spanKm = Math.max((n - s) * 111.2, (e - w) * 111.2 * Math.cos((lat * Math.PI) / 180));
  return { lat, lon, altitudeM: Math.min(4_000_000, Math.max(1_500, spanKm * 1600)) };
}
