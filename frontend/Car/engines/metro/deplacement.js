/**
 * Façon de se déplacer choisie par l'utilisateur, et calcul du trajet le plus court pour chacune, sans clé d'API :
 *  - « À pied et en transports » (sans véhicule) : métro, RER et Transilien avec la marche aux deux bouts, chaque
 *    marche tracée par les voies piétonnes (refineWalks) ; s'il n'y a aucune gare ou station à moins de 1,5 km, ou si
 *    marcher est plus rapide, le trajet à pied par les rues ;
 *  - « Vélo ou trottinette » (véhicule de moins de 50 km/h) : trajet à vélo par les rues et pistes cyclables ;
 *  - « Voiture ou moto » (véhicule de plus de 50 km/h) : trajet en voiture par les routes.
 * Les trajets par la route viennent du serveur (GET /api/v1/metro/trajet, OSRM sur OpenStreetMap) ; sans réponse, une
 * estimation à vol d'oiseau (détour de 30 %) à la vitesse moyenne du moyen. Résultat au format ItineraireEngine.
 */
import { WALK_DETOUR, distKm, routeMetro } from './metro.routing.js';

/** Les trois façons de se déplacer, dans l'ordre affiché. */
export const VEHICLES = Object.freeze([
  { id: 'aucun', glyph: '🚶', label: 'À pied et en transports', hint: 'Marche, métro, RER, Transilien' },
  { id: 'leger', glyph: '🚲', label: 'Vélo ou trottinette', hint: 'Véhicule de moins de 50 km/h' },
  { id: 'rapide', glyph: '🚗', label: 'Voiture ou moto', hint: 'Véhicule de plus de 50 km/h' },
]);

/** Profil de route, moyen de l'animation et vitesse d'estimation (km/h) de chaque façon. */
export const ROAD_OF = Object.freeze({
  aucun: { profile: 'pied', mode: 'marche', modeLabel: 'À pied', kmh: 4.5 },
  leger: { profile: 'velo', mode: 'velo', modeLabel: 'Vélo ou trottinette', kmh: 15 },
  rapide: { profile: 'voiture', mode: 'voiture', modeLabel: 'Voiture ou moto', kmh: 50 },
});

/** Au-delà de cette distance à vol d'oiseau (km), le trajet à pied n'est plus comparé aux transports. */
const FOOT_COMPARE_KM = 6;

const minutesOf = (it) => (it?.segments ?? []).reduce((n, s) => n + (Number(s.minutes) || 0), 0);

/** Deux points à moins de 2 m l'un de l'autre : le même endroit. */
const SAME_KM = 0.002;

/**
 * Points intermédiaires d'un trajet routé, entre le point de départ a et le point d'arrivée b.
 *
 * Le chemin du serveur (OSRM) commence et finit sur la voie la plus proche de chaque point (point « accroché » à la
 * rue). Avant, ces deux points étaient retirés (slice(1, -1)) : le tracé partait en ligne droite du départ vers le
 * 2e point du chemin, à travers les immeubles, et finissait de même à la gare. Maintenant : départ → voie la plus
 * proche → rues → voie de la gare ou de la station → gare. Seuls les points confondus avec a ou b sont retirés.
 */
export function walkWaypoints(a, b, pts) {
  const out = (pts ?? []).filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon));
  while (out.length && distKm(a, out[0]) < SAME_KM) out.shift();
  while (out.length && distKm(b, out[out.length - 1]) < SAME_KM) out.pop();
  return out;
}

/** Étape par la route (tracé réel) ou estimée (à vol d'oiseau), pour la façon `vehicle`. */
export function roadSegment(vehicle, a, b, road, label) {
  const r = ROAD_OF[vehicle];
  if (road?.found && Array.isArray(road.path)) {
    const pts = road.path.map(([lon, lat]) => ({ lat, lon }));
    return {
      index: 0, mode: r.mode, category: 'sol', modeLabel: r.modeLabel, label,
      from: { lat: a.lat, lon: a.lon }, to: { lat: b.lat, lon: b.lon },
      waypoints: walkWaypoints(a, b, pts), minutes: Math.max(1, road.minutes), km: road.km,
    };
  }
  const km = distKm(a, b) * WALK_DETOUR;
  return {
    index: 0, mode: r.mode, category: 'sol', modeLabel: r.modeLabel, label: `${label} (estimé à vol d’oiseau)`,
    from: { lat: a.lat, lon: a.lon }, to: { lat: b.lat, lon: b.lon }, waypoints: [], minutes: Math.max(1, (km / r.kmh) * 60), km, estimated: true,
  };
}

/** En dessous de cette distance (km), une marche n'est pas demandée au serveur (quai voisin, sortie de station). */
const WALK_ROUTE_MIN_KM = 0.05;

/**
 * Découpage du trajet en transports : chaque étape à pied (jusqu'à la première station, entre deux stations, depuis
 * la dernière) est recalculée par les rues et chemins piétons (OSRM, à pied), toutes en même temps ; les étapes en
 * métro, RER ou Transilien suivent déjà leurs voies. La durée totale est alors la vraie durée à pied.
 */
export async function refineWalks(itinerary, road) {
  const segments = await Promise.all((itinerary?.segments ?? []).map(async (seg) => {
    if (seg.mode !== 'marche' || distKm(seg.from, seg.to) < WALK_ROUTE_MIN_KM) return seg;
    let r = null;
    try { r = await road('pied', seg.from, seg.to); } catch { r = null; }
    if (!r?.found) return seg;
    const routed = roadSegment('aucun', seg.from, seg.to, r, seg.label);
    return { ...seg, waypoints: routed.waypoints, minutes: routed.minutes, km: routed.km, routed: true };
  }));
  return { ...itinerary, segments: segments.map((s, i) => ({ ...s, index: i })) };
}

/**
 * Trajet le plus court entre `a` et `b` pour la façon `vehicle`.
 * @param {{ network?: object|null, road: (profile: string, from?: object, to?: object) => Promise<object|null>, ms?: number }} o
 *   network : réseau du métro, du RER et du Transilien (ou null) ; road : trajet par la route d'un profil entre deux
 *   points (par défaut a et b).
 */
export async function planDeplacement(vehicle, a, b, { network = null, road, ms = Date.now() }) {
  const r = ROAD_OF[vehicle] ?? ROAD_OF.aucun;
  const viaRoad = async () => { try { return await road(r.profile, a, b); } catch { return null; } };
  if (vehicle === 'leger' || vehicle === 'rapide') {
    const seg = roadSegment(vehicle, a, b, await viaRoad(), r.modeLabel);
    return { source: 'local', summary: `${r.modeLabel} : ${Math.round(seg.minutes)} min, ${seg.km.toFixed(1).replace('.', ',')} km.`, segments: [seg] };
  }
  // Sans véhicule : transports si une gare ou station est à portée (marches recalculées par les voies piétonnes),
  // comparés au trajet à pied ; le plus court gagne.
  const transit0 = network ? routeMetro(network, a, b, ms) : null;
  const usesTransit = Boolean(transit0?.segments?.some((s) => s.mode === 'metro'));
  const crow = distKm(a, b);
  const [transit, footRoad] = await Promise.all([
    usesTransit ? refineWalks(transit0, road) : Promise.resolve(null),
    !usesTransit || crow <= FOOT_COMPARE_KM ? viaRoad() : Promise.resolve(null),
  ]);
  if (usesTransit && crow > FOOT_COMPARE_KM) return transit;
  const foot = roadSegment('aucun', a, b, footRoad, 'À pied jusqu’à l’arrivée');
  if (usesTransit && minutesOf(transit) < foot.minutes) return transit;
  const why = usesTransit ? 'plus rapide que les transports' : 'aucune gare ni station à moins de 1,5 km';
  return { source: 'local', summary: `À pied, ${why} : ${Math.round(foot.minutes)} min, ${foot.km.toFixed(1).replace('.', ',')} km.`, segments: [foot] };
}
