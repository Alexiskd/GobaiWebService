/**
 * Façon de se déplacer choisie par l'utilisateur, et calcul du trajet le plus court pour chacune, sans clé d'API :
 *  - « À pied et en transports » (sans véhicule) : métro, RER et Transilien avec la marche aux deux bouts ; s'il n'y a
 *    aucune gare ou station à moins de 1,5 km, ou si marcher est plus rapide, le trajet à pied par les rues ;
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

/** Étape par la route (tracé réel) ou estimée (à vol d'oiseau), pour la façon `vehicle`. */
export function roadSegment(vehicle, a, b, road, label) {
  const r = ROAD_OF[vehicle];
  if (road?.found && Array.isArray(road.path)) {
    const pts = road.path.map(([lon, lat]) => ({ lat, lon }));
    return {
      index: 0, mode: r.mode, category: 'sol', modeLabel: r.modeLabel, label,
      from: { lat: a.lat, lon: a.lon }, to: { lat: b.lat, lon: b.lon },
      waypoints: pts.length > 2 ? pts.slice(1, -1) : [], minutes: Math.max(1, road.minutes), km: road.km,
    };
  }
  const km = distKm(a, b) * WALK_DETOUR;
  return {
    index: 0, mode: r.mode, category: 'sol', modeLabel: r.modeLabel, label: `${label} (estimé à vol d’oiseau)`,
    from: { lat: a.lat, lon: a.lon }, to: { lat: b.lat, lon: b.lon }, waypoints: [], minutes: Math.max(1, (km / r.kmh) * 60), km, estimated: true,
  };
}

/**
 * Trajet le plus court entre `a` et `b` pour la façon `vehicle`.
 * @param {{ network?: object|null, road: (profile: string) => Promise<object|null>, ms?: number }} o
 *   network : réseau du métro, du RER et du Transilien (ou null) ; road : trajet par la route d'un profil.
 */
export async function planDeplacement(vehicle, a, b, { network = null, road, ms = Date.now() }) {
  const r = ROAD_OF[vehicle] ?? ROAD_OF.aucun;
  const viaRoad = async () => { try { return await road(r.profile); } catch { return null; } };
  if (vehicle === 'leger' || vehicle === 'rapide') {
    const seg = roadSegment(vehicle, a, b, await viaRoad(), r.modeLabel);
    return { source: 'local', summary: `${r.modeLabel} : ${Math.round(seg.minutes)} min, ${seg.km.toFixed(1).replace('.', ',')} km.`, segments: [seg] };
  }
  // Sans véhicule : transports si une gare ou station est à portée, comparés au trajet à pied.
  const transit = network ? routeMetro(network, a, b, ms) : null;
  const usesTransit = Boolean(transit?.segments?.some((s) => s.mode === 'metro'));
  const crow = distKm(a, b);
  if (usesTransit && crow > FOOT_COMPARE_KM) return transit;
  const foot = roadSegment('aucun', a, b, await viaRoad(), 'À pied jusqu’à l’arrivée');
  if (usesTransit && minutesOf(transit) < foot.minutes) return transit;
  const why = usesTransit ? 'plus rapide que les transports' : 'aucune gare ni station à moins de 1,5 km';
  return { source: 'local', summary: `À pied, ${why} : ${Math.round(foot.minutes)} min, ${foot.km.toFixed(1).replace('.', ',')} km.`, segments: [foot] };
}
