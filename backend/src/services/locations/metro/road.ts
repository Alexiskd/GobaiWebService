/**
 * Trajet par la route, sans clé d'API : serveurs OSRM publics de FOSSGIS (routing.openstreetmap.de), données
 * OpenStreetMap. Trois profils : à pied (pied), vélo ou trottinette (velo), voiture ou moto (voiture). Le serveur
 * renvoie le trajet le plus rapide par les rues, chemins et routes ; à pied et à vélo, c'est aussi le plus court.
 * Fonctions pures, testées dans road.spec.ts ; l'appel réseau est dans metro.service.ts.
 */

/** Profils acceptés, et profil OSRM de chacun. */
export const ROAD_PROFILES = Object.freeze({ pied: 'routed-foot', velo: 'routed-bike', voiture: 'routed-car' } as const);
export type RoadProfile = keyof typeof ROAD_PROFILES;

/** Distance la plus longue acceptée par profil (km, à vol d'oiseau) : au-delà, pas de calcul. */
export const ROAD_MAX_KM: Readonly<Record<RoadProfile, number>> = Object.freeze({ pied: 80, velo: 400, voiture: 3000 });

/** Point « lat,lon » valide, ou null. */
export function parseLatLon(text: string | undefined): { lat: number; lon: number } | null {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(String(text ?? ''));
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

/** Nombre de trajets le plus grand qu'une requête peut demander (le plus rapide et ses variantes). */
export const ROAD_MAX_ROUTES = 4;

/** Nombre de trajets demandé, ramené entre 1 et ROAD_MAX_ROUTES (1 si la valeur est absente ou illisible). */
export function routeCount(text: string | number | undefined): number {
  const n = Math.floor(Number(text));
  return Number.isFinite(n) ? Math.min(ROAD_MAX_ROUTES, Math.max(1, n)) : 1;
}

/**
 * Adresse de la requête OSRM (tracé complet en GeoJSON). `routes` : nombre de trajets voulus ; au-delà de 1, OSRM
 * est prié de chercher des variantes (il en renvoie autant qu'il en trouve, parfois aucune).
 */
export function osrmUrl(profile: RoadProfile, a: { lat: number; lon: number }, b: { lat: number; lon: number }, routes = 1): string {
  const c = (p: { lat: number; lon: number }) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`;
  const alternatives = routes > 1 ? String(routeCount(routes) - 1) : 'false';
  return `https://routing.openstreetmap.de/${ROAD_PROFILES[profile]}/route/v1/driving/${c(a)};${c(b)}?overview=full&geometries=geojson&alternatives=${alternatives}&steps=false`;
}

/** Garde au plus `max` points d'un tracé, régulièrement espacés (premier et dernier compris). */
export function thinPath(coords: [number, number][], max = 300): [number, number][] {
  if (coords.length <= max) return coords;
  const out: [number, number][] = [];
  for (let i = 0; i < max; i++) out.push(coords[Math.round((i * (coords.length - 1)) / (max - 1))]);
  return out;
}

/** Un trajet par la route : distance, durée et tracé [[lon, lat]]. */
export type RoadRoute = { km: number; minutes: number; path: [number, number][] };

/** Un trajet de la réponse OSRM → { km, minutes, path }, ou null s'il est inutilisable. */
function parseRoute(r: any): RoadRoute | null {
  if (!r || !(r.distance >= 0) || !(r.duration >= 0)) return null;
  const coords = (r.geometry?.coordinates ?? []).filter((c: unknown) => Array.isArray(c) && c.length >= 2) as [number, number][];
  return {
    km: Math.round(r.distance) / 1000,
    minutes: Math.round((r.duration / 60) * 10) / 10,
    path: thinPath(coords.map((c) => [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6] as [number, number])),
  };
}

/** Réponse OSRM → au plus `max` trajets, du plus court au plus long en durée (liste vide si aucun trajet). */
export function parseOsrmAll(json: any, max = ROAD_MAX_ROUTES): RoadRoute[] {
  const routes: unknown[] = json?.code === 'Ok' && Array.isArray(json.routes) ? json.routes : [];
  const out = routes.map(parseRoute).filter((r): r is RoadRoute => r !== null);
  return out.sort((x, y) => x.minutes - y.minutes).slice(0, Math.max(1, max));
}

/** Réponse OSRM → { km, minutes, path [[lon, lat]] } du premier trajet, ou null si aucun trajet. */
export function parseOsrm(json: any): RoadRoute | null {
  return parseRoute(json?.code === 'Ok' ? json.routes?.[0] : null);
}
