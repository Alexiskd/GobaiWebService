// Trajet par la route (OSRM sans clé) : points, adresse, lecture de la réponse.
import { ROAD_PROFILES, osrmUrl, parseLatLon, parseOsrm, parseOsrmAll, routeCount, thinPath } from './road';

describe('trajet par la route', () => {
  it('lit les points « lat,lon »', () => {
    expect(parseLatLon('48.8584,2.2945')).toEqual({ lat: 48.8584, lon: 2.2945 });
    expect(parseLatLon(' -33.9 , 151.2 ')).toEqual({ lat: -33.9, lon: 151.2 });
    expect(parseLatLon('91,0')).toBeNull();
    expect(parseLatLon('Paris')).toBeNull();
    expect(parseLatLon(undefined)).toBeNull();
  });

  it('écrit l’adresse OSRM du bon profil', () => {
    const url = osrmUrl('velo', { lat: 48.85, lon: 2.35 }, { lat: 48.86, lon: 2.36 });
    expect(url).toContain(`/${ROAD_PROFILES.velo}/route/v1/driving/2.350000,48.850000;2.360000,48.860000?`);
    expect(osrmUrl('voiture', { lat: 0, lon: 0 }, { lat: 1, lon: 1 })).toContain('routed-car');
    expect(osrmUrl('pied', { lat: 0, lon: 0 }, { lat: 1, lon: 1 })).toContain('routed-foot');
  });

  it('lit la réponse OSRM et allège le tracé', () => {
    const coords = Array.from({ length: 1000 }, (_, i) => [2 + i / 1e4, 48 + i / 1e4]);
    const r = parseOsrm({ code: 'Ok', routes: [{ distance: 12345, duration: 1800, geometry: { coordinates: coords } }] })!;
    expect(r.km).toBe(12.345);
    expect(r.minutes).toBe(30);
    expect(r.path.length).toBe(300);
    expect(r.path[0]).toEqual([2, 48]);
    expect(r.path.at(-1)).toEqual([2.0999, 48.0999]);
    expect(parseOsrm({ code: 'NoRoute', routes: [] })).toBeNull();
    expect(thinPath([[0, 0], [1, 1]], 300)).toHaveLength(2);
  });

  it('demande des variantes et les rend du plus court au plus long', () => {
    // Un seul trajet : aucune variante demandée ; quatre trajets : trois variantes.
    expect(osrmUrl('pied', { lat: 0, lon: 0 }, { lat: 1, lon: 1 })).toContain('alternatives=false');
    expect(osrmUrl('pied', { lat: 0, lon: 0 }, { lat: 1, lon: 1 }, 4)).toContain('alternatives=3');
    expect(osrmUrl('pied', { lat: 0, lon: 0 }, { lat: 1, lon: 1 }, 99)).toContain('alternatives=3');
    // Nombre de trajets : entre 1 et 4.
    expect([routeCount(undefined), routeCount('0'), routeCount('3'), routeCount('12'), routeCount('x')]).toEqual([1, 1, 3, 4, 1]);
    // Cinq trajets reçus dans le désordre, dont un illisible : quatre au plus, triés par durée.
    const g = { coordinates: [[2, 48], [2.1, 48.1]] };
    const routes = [1500, 600, 900, -1, 1200, 2400].map((duration) => ({ distance: 1000, duration, geometry: g }));
    expect(parseOsrmAll({ code: 'Ok', routes }).map((r) => r.minutes)).toEqual([10, 15, 20, 25]);
    expect(parseOsrmAll({ code: 'Ok', routes }, 2)).toHaveLength(2);
    expect(parseOsrmAll({ code: 'NoRoute', routes: [] })).toEqual([]);
  });
});
