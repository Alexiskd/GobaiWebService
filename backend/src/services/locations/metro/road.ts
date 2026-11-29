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

/** Adresse de la requête OSRM (tracé complet en GeoJSON). */
export function osrmUrl(profile: RoadProfile, a: { lat: number; lon: number }, b: { lat: number; lon: number }): string {
  const c = (p: { lat: number; lon: number }) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`;
  return `https://routing.openstreetmap.de/${ROAD_PROFILES[profile]}/route/v1/driving/${c(a)};${c(b)}?overview=full&geometries=geojson&alternatives=false&steps=false`;
}

/** Garde au plus `max` points d'un tracé, régulièrement espacés (premier et dernier compris). */
export function thinPath(coords: [number, number][], max = 300): [number, number][] {
  if (coords.length <= max) return coords;
  const out: [number, number][] = [];
  for (let i = 0; i < max; i++) out.push(coords[Math.round((i * (coords.length - 1)) / (max - 1))]);
  return out;
}

/** Réponse OSRM → { km, minutes, path [[lon, lat]] }, ou null si aucun trajet. */
export function parseOsrm(json: any): { km: number; minutes: number; path: [number, number][] } | null {
  const r = json?.code === 'Ok' ? json.routes?.[0] : null;
  if (!r || !(r.distance >= 0) || !(r.duration >= 0)) return null;
  const coords = (r.geometry?.coordinates ?? []).filter((c: unknown) => Array.isArray(c) && c.length >= 2) as [number, number][];
  return {
    km: Math.round(r.distance) / 1000,
    minutes: Math.round((r.duration / 60) * 10) / 10,
    path: thinPath(coords.map((c) => [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6] as [number, number])),
  };
}
