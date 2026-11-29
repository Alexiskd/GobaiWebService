// Métro : lecture d'OpenStreetMap (tracés raccordés, tunnels, arrêts dans l'ordre), temps réel PRIM.
import { joinWays, lineId, lineInfo, ratpLineType, matchRatpStation, normColor, normName, parseOverpass, parsePassages, parseRatpSchedules, ratpLineCode, ratpMinutes, simplifyPath, tunnelDepthM, wayHeight } from './metro';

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

  it('lit le temps réel RATP sans clé (lignes, stations, messages)', () => {
    expect(ratpLineCode('3bis')).toBe('3b');
    expect(ratpLineCode('14')).toBe('14');
    const list = [{ name: 'Châtelet', slug: 'chatelet' }, { name: 'Charles de Gaulle-Etoile', slug: 'charles+de+gaulle+etoile' }];
    expect(matchRatpStation('Châtelet', list)).toBe('chatelet');
    expect(matchRatpStation('Charles de Gaulle - Étoile', list)).toBe('charles+de+gaulle+etoile');
    expect(matchRatpStation('Nation', list)).toBeNull();
    expect(ratpMinutes('3 mn')).toBe(3);
    expect(ratpMinutes("A l'approche")).toBe(0);
    expect(ratpMinutes('Train à quai')).toBe(0);
    expect(ratpMinutes('Service terminé')).toBeNull();
    const now = Date.parse('2026-11-29T20:00:00Z');
    const items = parseRatpSchedules({ result: { schedules: [{ message: '5 mn', destination: 'La Defense' }, { message: '1 mn', destination: 'Chateau de Vincennes' }, { message: 'Service terminé', destination: 'X' }] } }, '1', now);
    expect(items).toEqual([
      { line: '1', destination: 'Chateau de Vincennes', at: '2026-11-29T20:01:00.000Z' },
      { line: '1', destination: 'La Defense', at: '2026-11-29T20:05:00.000Z' },
    ]);
  });

  it('reconnaît les lignes de RER et de Transilien, écarte les autres trains', () => {
    expect(lineInfo({ route: 'train', ref: 'A', network: 'RER' })).toEqual({ id: 'rer-a', mode: 'rer', name: 'RER A' });
    expect(lineInfo({ route: 'train', name: 'RER B : Robinson → Aéroport CDG 2' })?.id).toBe('rer-b');
    expect(lineInfo({ route: 'train', ref: 'H', network: 'Transilien' })).toEqual({ id: 'tn-h', mode: 'transilien', name: 'Ligne H' });
    expect(lineInfo({ route: 'train', name: 'Transilien ligne J' })?.id).toBe('tn-j');
    expect(lineInfo({ route: 'train', name: 'TER Normandie', ref: 'K' })).toBeNull();
    expect(lineInfo({ route: 'subway', ref: '14' })?.mode).toBe('metro');
    expect(ratpLineCode('rer-b')).toBe('B');
    expect(ratpLineType('rer-b')).toBe('rers');
    expect(ratpLineType('tn-h')).toBeNull();
    expect(ratpLineType('3bis')).toBe('metros');
  });

  it('range métro, RER et Transilien dans un même réseau, stations communes fusionnées', () => {
    const net = parseOverpass({ elements: [
      ...SAMPLE.elements,
      { type: 'relation', id: 9, tags: { route: 'train', ref: 'A', network: 'RER' }, members: [{ type: 'node', ref: 11, role: 'stop' }, { type: 'node', ref: 13, role: 'stop' }, { type: 'way', ref: 200, role: '' }] },
      { type: 'way', id: 200, tags: { railway: 'rail' }, geometry: [{ lat: 48.86, lon: 2.35 }, { lat: 48.87, lon: 2.36 }] },
    ] } as any);
    expect(net.lines.map((l) => l.id)).toEqual(['4', '6', 'rer-a']);
    expect(net.lines.at(-1)!.mode).toBe('rer');
    expect(net.stations.find((st) => st.name === 'Châtelet')!.lines).toEqual(['4', 'rer-a']);
  });
});
