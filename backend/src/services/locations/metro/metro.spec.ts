// Métro : lecture d'OpenStreetMap (tracés raccordés, tunnels, arrêts dans l'ordre), temps réel PRIM.
import { joinWays, lineId, normColor, normName, parseOverpass, parsePassages, simplifyPath, tunnelDepthM, wayHeight } from './metro';

// Petit réseau : la ligne 4 sur trois voies (la 2e à l'envers), trois arrêts, la ligne 6 en viaduc.
const SAMPLE = {
  elements: [
    { type: 'relation', id: 1, tags: { route: 'subway', ref: '4', colour: '#c04191' }, members: [
      { type: 'node', ref: 10, role: 'stop' }, { type: 'node', ref: 11, role: 'stop' }, { type: 'node', ref: 12, role: 'stop' },
      { type: 'way', ref: 100, role: '' }, { type: 'way', ref: 101, role: '' }, { type: 'way', ref: 102, role: '' },
    ] },
    { type: 'relation', id: 2, tags: { route: 'subway', name: 'Métro 6 : Étoile → Nation' }, members: [
      { type: 'node', ref: 12, role: 'stop' }, { type: 'node', ref: 13, role: 'stop' }, { type: 'way', ref: 103, role: '' },
    ] },
    { type: 'way', id: 100, tags: { railway: 'subway', tunnel: 'yes', layer: '-2' }, geometry: [{ lat: 48.85, lon: 2.34 }, { lat: 48.855, lon: 2.345 }] },
    { type: 'way', id: 101, tags: { railway: 'subway', tunnel: 'yes' }, geometry: [{ lat: 48.86, lon: 2.35 }, { lat: 48.855, lon: 2.345 }] },
    { type: 'way', id: 102, tags: { railway: 'subway', tunnel: 'yes' }, geometry: [{ lat: 48.86, lon: 2.35 }, { lat: 48.865, lon: 2.355 }] },
    { type: 'way', id: 103, tags: { railway: 'subway', bridge: 'yes', layer: '1' }, geometry: [{ lat: 48.865, lon: 2.355 }, { lat: 48.87, lon: 2.36 }] },
    { type: 'node', id: 10, lat: 48.85, lon: 2.34, tags: { name: 'Odéon' } },
    { type: 'node', id: 11, lat: 48.8601, lon: 2.3499, tags: { name: 'Châtelet', 'ref:FR:STIF': '22092' } },
    { type: 'node', id: 12, lat: 48.865, lon: 2.355, tags: { name: 'Réaumur' } },
    { type: 'node', id: 13, lat: 48.87, lon: 2.36, tags: { name: 'Nation' } },
  ],
} as any;

describe('métro', () => {
  it('place les tunnels sous terre et les viaducs au-dessus', () => {
    expect(wayHeight({ tunnel: 'yes', layer: '-2' })).toBe(tunnelDepthM(-2));
    expect(wayHeight({ bridge: 'yes' })).toBeGreaterThan(0);
    expect(wayHeight({ railway: 'subway' })).toBeLessThan(0);
    expect(tunnelDepthM(-3)).toBeLessThan(tunnelDepthM(-1));
  });

  it('raccorde les voies bout à bout, même à l’envers', () => {
    const p = joinWays([
      { coords: [[0, 0], [1, 0]], h: -18 }, { coords: [[2, 0], [1, 0]], h: -18 }, { coords: [[2, 0], [3, 0]], h: 8 },
    ]);
    expect(p.map((x) => x[0])).toEqual([0, 1, 2, 3]);
    expect(p.at(-1)![2]).toBe(8);
  });

  it('lit les lignes, les arrêts dans l’ordre et les stations communes', () => {
    const net = parseOverpass(SAMPLE, new Date('2026-11-29T00:00:00Z'));
    expect(net.lines.map((l) => l.id)).toEqual(['4', '6']);
    const p4 = net.lines[0].patterns[0];
    expect(p4.stops.map((s) => s.name)).toEqual(['Odéon', 'Châtelet', 'Réaumur']);
    expect(p4.stops[0].km).toBe(0);
    expect(p4.stops[1].km).toBeGreaterThan(0);
    expect(p4.stops[2].km).toBeGreaterThan(p4.stops[1].km);
    expect(p4.path.every((x) => x[2] < 0)).toBe(true);
    expect(net.lines[0].color).toBe('#C04191');
    expect(net.lines[1].color).toBe('#83C491');
    const reaumur = net.stations.find((s) => s.name === 'Réaumur')!;
    expect(reaumur.lines).toEqual(['4', '6']);
    expect(net.stations.find((s) => s.name === 'Châtelet')!.ref).toBe('22092');
  });

  it('nomme les lignes et normalise couleurs et noms', () => {
    expect(lineId({ ref: '7bis' })).toBe('7bis');
    expect(lineId({ name: 'Métro 14' })).toBe('14');
    expect(normColor('#abc')).toBe('#AABBCC');
    expect(normName('Saint-Germain-des-Prés')).toBe('saint-germain-des-pres');
  });

  it('allège un tracé sans perdre les changements de hauteur', () => {
    const p = simplifyPath([[0, 48, -18], [0.00001, 48, -18], [0.00002, 48, 8], [0.001, 48, 8]]);
    expect(p.length).toBeGreaterThanOrEqual(3);
  });

  it('lit les prochains passages SIRI Lite', () => {
    const items = parsePassages({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: [
      { MonitoredVehicleJourney: { LineRef: { value: 'STIF:Line::C01374:' }, DestinationName: [{ value: 'Mairie de Montrouge' }], MonitoredCall: { ExpectedDepartureTime: '2026-11-29T19:05:00Z' } } },
      { MonitoredVehicleJourney: { LineRef: { value: 'STIF:Line::C01374:' }, DestinationName: [{ value: 'Porte de Clignancourt' }], MonitoredCall: { ExpectedArrivalTime: '2026-11-29T19:02:00Z' } } },
    ] }] } } });
    expect(items.map((i) => i.destination)).toEqual(['Porte de Clignancourt', 'Mairie de Montrouge']);
    expect(items[0].line).toBe('C01374');
  });
});
