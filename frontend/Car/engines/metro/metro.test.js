// Tests du moteur du métro : node --test metro.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROFILES, headwayS, hopDistanceAt, hopTimeS, kmAt, dwellAt, lineLabel, lineMode, pointAtKm, profileOf, serviceDay, stationLinesOf, timetable, trainsOnPattern } from './metro.motion.js';
import { cameraOverMetro, routeLines, routeRides, trainSize } from './metro.layer.js';
import { carKm, carParts, stockOf } from './train.model.js';
import { nearMetro, routeMetro, routeMetroAlternatives } from './metro.routing.js';
import { MAX_TRAJETS, VEHICLES, planDeplacement, planTrajets, refineWalks, sortTrajets, walkWaypoints } from './deplacement.js';
import { getRoute, routeFrame, routeLabelRanges, segmentPoints, setRoute, splitUnderground, subscribeRoute } from './route.store.js';
import { boardText, calcPassages, liveOffsets, mergePassages, sameTerminus, stationKey } from './metro.live.js';

const P = PROFILES.standard;

test('temps entre deux stations : profil trapézoïdal, triangulaire si l’interstation est courte', () => {
  // 560 m (interstation moyenne) : ≈ 48 s de roulage à 70 km/h de pointe.
  const t = hopTimeS(560, P);
  assert.ok(t > 40 && t < 55, `560 m → ${t.toFixed(1)} s`);
  // Longue interstation : la vitesse moyenne approche la vitesse de pointe.
  assert.ok(2000 / hopTimeS(2000, P) * 3.6 > 55);
  // Très courte : triangle (jamais la vitesse de pointe).
  const short = hopTimeS(150, P);
  assert.ok(Math.abs(short - 2 * Math.sqrt(150 / P.accel)) < 1e-6);
  assert.equal(hopTimeS(0, P), 0);
});

test('distance parcourue : continue, croissante, de 0 à la longueur de l’interstation', () => {
  for (const d of [150, 560, 1800]) {
    const T = hopTimeS(d, P);
    let prev = -1;
    for (let k = 0; k <= 50; k++) {
      const s = hopDistanceAt(d, (T * k) / 50, P);
      assert.ok(s >= prev - 1e-9);
      prev = s;
    }
    assert.ok(Math.abs(hopDistanceAt(d, T, P) - d) < 1e-6);
    assert.ok(Math.abs(hopDistanceAt(d, T / 2, P) - d / 2) < 1e-6, 'symétrique : moitié du temps = moitié de la distance');
  }
});

const STOPS = [{ km: 0 }, { km: 0.6 }, { km: 1.1 }, { km: 2.0 }];
test('horaire et position : à quai pendant l’arrêt, puis en route', () => {
  const tt = timetable(STOPS, P);
  assert.equal(tt.dep[1] - tt.arr[1], P.dwellS);
  assert.equal(kmAt(STOPS, tt, tt.arr[1] + 5, P).stop, 1);
  const mid = kmAt(STOPS, tt, (tt.dep[1] + tt.arr[2]) / 2, P);
  assert.equal(mid.stop, -1);
  assert.ok(mid.km > 0.6 && mid.km < 1.1);
  assert.equal(kmAt(STOPS, tt, tt.total + 10, P).km, 2.0);
});

test('point sur le tracé au kilomètre', () => {
  const path = [[2.3, 48.8, -18], [2.31, 48.8, -18], [2.32, 48.8, 8]];
  const km = [0, 0.73, 1.46];
  const p = pointAtKm(path, km, 1.095);
  assert.ok(Math.abs(p.lon - 2.315) < 1e-9);
  assert.ok(p.h > -18 && p.h < 8);
  assert.ok(Math.abs(p.heading - 90) < 1);
});

test('service et fréquences à l’heure de Paris', () => {
  // Mardi 1er décembre 2026, 8 h 30 à Paris (UTC+1) : pointe.
  const peak = Date.parse('2026-12-01T07:30:00Z');
  assert.equal(headwayS('4', peak), 105);
  assert.equal(headwayS('8', peak), 150);
  assert.equal(headwayS('3bis', peak), 300);
  // 3 h du matin un mercredi : service fermé (la veille finissait à 1 h 15).
  assert.equal(serviceDay(Date.parse('2026-12-02T02:00:00Z')).open, false);
  // Samedi 1 h 45 : encore ouvert (nuit du vendredi au samedi, jusqu'à 2 h 15).
  assert.equal(serviceDay(Date.parse('2026-12-05T00:45:00Z')).open, true);
});

test('rames d’une mission : environ durée / fréquence, aucune à 4 h du matin', () => {
  const tt = timetable(Array.from({ length: 25 }, (_, i) => ({ km: i * 0.6 })), P);
  const noon = Date.parse('2026-12-01T11:00:00Z');
  const n = trainsOnPattern(tt, noon, '8').length;
  const expected = tt.total / headwayS('8', noon);
  assert.ok(Math.abs(n - expected) <= 1.01, `${n} rames, ${expected.toFixed(1)} attendues`);
  assert.equal(trainsOnPattern(tt, Date.parse('2026-12-02T03:00:00Z'), '8').length, 0);
});

// Petit réseau : ligne 1 (A–B–C, ouest-est), ligne 4 (D–B–E, nord-sud), correspondance à B.
const mk = (line, stops) => {
  const path = stops.map((s) => [s.lon, s.lat, -18]);
  const pathKm = [0]; for (let i = 1; i < stops.length; i++) pathKm.push(pathKm[i - 1] + 1.0);
  return { id: `${line}-${stops[0].name}`, line, from: stops[0].name, to: stops.at(-1).name, path, pathKm, stops: stops.map((s, i) => ({ ...s, km: pathKm[i], h: -18 })) };
};
const S = { A: { name: 'A', lat: 48.86, lon: 2.30 }, B: { name: 'B', lat: 48.86, lon: 2.3137 }, C: { name: 'C', lat: 48.86, lon: 2.3274 }, D: { name: 'D', lat: 48.869, lon: 2.3137 }, E: { name: 'E', lat: 48.851, lon: 2.3137 } };
const NET = {
  lines: [
    { id: '1', color: '#FFCE00', patterns: [mk('1', [S.A, S.B, S.C]), mk('1', [S.C, S.B, S.A])] },
    { id: '4', color: '#C04191', patterns: [mk('4', [S.D, S.B, S.E]), mk('4', [S.E, S.B, S.D])] },
  ],
  stations: [
    { ...S.A, lines: ['1'] }, { ...S.B, lines: ['1', '4'] }, { ...S.C, lines: ['1'] }, { ...S.D, lines: ['4'] }, { ...S.E, lines: ['4'] },
  ],
};

test('itinéraire : marche, deux lignes avec correspondance, marche ; animation qui accélère et s’arrête', () => {
  const noon = Date.parse('2026-12-01T11:00:00Z');
  const r = routeMetro(NET, { lat: 48.8601, lon: 2.2995 }, { lat: 48.8509, lon: 2.3138 }, noon);
  assert.deepEqual(r.segments.map((s) => s.mode), ['marche', 'metro', 'metro', 'marche']);
  assert.equal(r.segments[1].line, '1');
  assert.equal(r.segments[2].line, '4');
  assert.equal(r.segments[1].color, '#FFCE00');
  const ease = r.segments[1].ease;
  assert.deepEqual(ease[0], [0, 0]);
  assert.ok(Math.abs(ease.at(-1)[0] - 1) < 1e-9 && Math.abs(ease.at(-1)[1] - 1) < 1e-9);
  for (let i = 1; i < ease.length; i++) assert.ok(ease[i][0] >= ease[i - 1][0] && ease[i][1] >= ease[i - 1][1] - 1e-9);
  assert.match(r.summary, /2 lignes, 1 correspondance/);
});

test('itinéraire : à pied si c’est plus court, rien loin du métro', () => {
  const near = routeMetro(NET, { lat: 48.86, lon: 2.3001 }, { lat: 48.8601, lon: 2.3008 }, Date.parse('2026-12-01T11:00:00Z'));
  assert.deepEqual(near.segments.map((s) => s.mode), ['marche']);
  assert.equal(routeMetro(NET, { lat: 45.76, lon: 4.83 }, S.C), null);
  assert.equal(nearMetro(NET, { lat: 45.76, lon: 4.83 }), false);
});

test('calque : visible au-dessus de Paris, sous 120 km d’altitude', () => {
  assert.equal(cameraOverMetro(2.35, 48.86, 5_000), true);
  assert.equal(cameraOverMetro(2.35, 48.86, 500_000), false);
  assert.equal(cameraOverMetro(4.83, 45.76, 5_000), false);
});

test('temps réel : clés de station, terminus, panneau', () => {
  assert.equal(stationKey('Châtelet'), 'chatelet');
  assert.equal(stationKey('Saint-Germain-des-Prés'), 'saint-germain-des-pres');
  assert.ok(sameTerminus('La Defense', 'La Défense (Grande Arche)'));
  assert.ok(!sameTerminus('Nation', 'Château de Vincennes'));
  const now = Date.parse('2026-11-29T19:00:00Z');
  const txt = boardText('Châtelet', [{ line: '1', destination: 'La Defense', at: '2026-11-29T19:03:00Z' }, { line: '1', destination: 'Vincennes', at: '2026-11-29T19:00:20Z' }], now);
  assert.match(txt, /M1 → La Defense · 3 min/);
  assert.match(txt, /à quai/);
  assert.match(boardText('Nation', [], now), /service terminé/);
  assert.match(boardText('Nation', [{ line: 'tn-h', destination: 'Persan', at: '2026-11-29T19:05:00Z', calc: true }], now), /horaires calculés[\s\S]*Ligne H → Persan · ≈ 5 min/);
});

test('recalage : la rame de la mission passe à la station à l’heure annoncée', () => {
  const stops = [{ km: 0, name: 'A' }, { km: 0.6, name: 'Châtelet' }, { km: 1.3, name: 'C' }];
  const tt = timetable(stops, P);
  const pat = { id: 'r1', to: 'C', stops };
  const at = Date.parse('2026-11-29T14:00:00Z'); // 15 h à Paris
  const offs = liveOffsets([{ line: '1', pat, tt }], 'chatelet', [{ line: '1', destination: 'C', at: new Date(at).toISOString() }], at - 60_000);
  const o = offs.get('r1');
  assert.ok(o && o.offsetS >= 0 && o.offsetS < headwayS('1', at));
  // À l'heure annoncée, une rame de la mission est à quai à Châtelet (son tau tombe dans l'arrêt).
  const taus = trainsOnPattern(tt, at, '1', o.offsetS);
  assert.ok(taus.some((tau) => tau >= tt.arr[1] - 1 && tau <= tt.dep[1] + 1), JSON.stringify(taus));
  // Destination inconnue ou terminus d'arrivée : pas de recalage.
  assert.equal(liveOffsets([{ line: '1', pat, tt }], 'c', [{ line: '1', destination: 'C', at: new Date(at).toISOString() }], at).size, 0);
  assert.equal(liveOffsets([{ line: '1', pat, tt }], 'chatelet', [{ line: '1', destination: 'Z', at: new Date(at).toISOString() }], at).size, 0);
});

test('RER et Transilien : profils, intervalles et noms', () => {
  assert.equal(profileOf('rer-a'), PROFILES.rer);
  assert.equal(profileOf('tn-h'), PROFILES.transilien);
  assert.equal(lineMode('7bis'), 'metro');
  assert.equal(lineLabel('rer-b'), 'RER B');
  assert.equal(lineLabel('tn-l'), 'Ligne L');
  assert.equal(lineLabel('14'), 'M14');
  const peak = Date.parse('2026-12-01T07:30:00Z'); // mardi 8 h 30 à Paris
  assert.equal(headwayS('rer-a', peak), 600);
  assert.equal(headwayS('tn-h', peak), 900);
  // 3 km entre deux gares : le RER va bien plus vite que le métro.
  assert.ok(hopTimeS(3000, PROFILES.rer) < hopTimeS(3000, PROFILES.standard));
  assert.equal(cameraOverMetro(2.07, 48.80, 20_000), true); // Versailles
});

test('horaires calculés : prochains passages de chaque mission, sans clé', () => {
  const stops = [{ km: 0, name: 'A' }, { km: 0.6, name: 'Châtelet' }, { km: 1.3, name: 'C' }];
  const tt = timetable(stops, P);
  const pats = [{ line: '1', pat: { id: 'r1', to: 'C', stops }, tt }, { line: '1', pat: { id: 'r2', to: 'A', stops: [...stops].reverse() }, tt: timetable([...stops].reverse().map((s, i, a) => ({ ...s, km: a[0].km - s.km })), P) }];
  const ms = Date.parse('2026-11-29T14:00:00Z'); // dimanche 15 h à Paris
  const items = calcPassages(pats, 'chatelet', ms);
  // Deux par sens, dans l'ordre, tous à venir et espacés d'un intervalle.
  assert.equal(items.length, 4);
  assert.ok(items.every((it) => it.calc && Date.parse(it.at) >= ms));
  const toC = items.filter((it) => it.destination === 'C').map((it) => Date.parse(it.at));
  assert.equal((toC[1] - toC[0]) / 1000, headwayS('1', ms));
  assert.ok(toC[0] - ms <= headwayS('1', ms) * 1000);
  // Terminus d'arrivée : aucun départ.
  assert.equal(calcPassages(pats.slice(0, 1), 'c', ms).length, 0);
  // Le direct remplace le calcul pour sa ligne.
  const live = [{ line: '1', destination: 'C', at: new Date(ms + 60_000).toISOString() }];
  assert.ok(mergePassages(live, items).every((it) => !it.calc));
  assert.equal(mergePassages(live, [{ line: 'tn-h', destination: 'X', at: new Date(ms).toISOString(), calc: true }]).length, 2);
});

test('façons de se déplacer : trajet le plus court, à pied sans gare proche, estimation sans serveur', async () => {
  const net = { lines: [], stations: [] };
  const a = { lat: 48.85, lon: 2.35 }, b = { lat: 48.86, lon: 2.36 };
  const road = (profile) => Promise.resolve({ found: true, km: 1.6, minutes: profile === 'pied' ? 20 : profile === 'velo' ? 7 : 5, path: [[2.35, 48.85], [2.355, 48.855], [2.36, 48.86]] });
  const pied = await planDeplacement('aucun', a, b, { network: net, road });
  assert.equal(pied.segments[0].mode, 'marche');
  assert.equal(pied.segments[0].minutes, 20);
  assert.match(pied.summary, /aucune gare/);
  assert.equal(pied.segments[0].waypoints.length, 1);
  assert.equal((await planDeplacement('leger', a, b, { road })).segments[0].mode, 'velo');
  assert.equal((await planDeplacement('rapide', a, b, { road })).segments[0].minutes, 5);
  // Serveur injoignable : estimation à vol d'oiseau.
  const est = await planDeplacement('rapide', a, b, { road: () => Promise.reject(new Error('hors ligne')) });
  assert.ok(est.segments[0].estimated && est.segments[0].minutes >= 1);
  assert.deepEqual(VEHICLES.map((v) => v.id), ['aucun', 'leger', 'rapide']);
});

test('tracé sur la carte : magasin du trajet et cadrage de la caméra', () => {
  const seen = [];
  const off = subscribeRoute((r, o) => seen.push([r, o.focus]));
  const it = { segments: [{ mode: 'marche', from: { lat: 48.85, lon: 2.35 }, to: { lat: 48.86, lon: 2.36 }, waypoints: [{ lat: 48.855, lon: 2.352 }] }] };
  setRoute(it, { focus: true });
  assert.equal(getRoute(), it);
  assert.deepEqual(seen.at(-1), [it, true]);
  assert.equal(segmentPoints(it.segments[0]).length, 3);
  const f = routeFrame(it);
  assert.ok(Math.abs(f.lat - 48.855) < 1e-9 && f.altitudeM >= 1500 && f.altitudeM < 10_000);
  setRoute({ segments: [] });
  assert.equal(getRoute(), null);
  off();
  setRoute(it);
  assert.equal(seen.length, 2);
  setRoute(null);
});

test('tracé : parties en tunnel séparées des parties au sol, sans trou', () => {
  const pts = [{ lat: 0, lon: 0, h: -18 }, { lat: 0, lon: 1, h: -18 }, { lat: 0, lon: 2, h: 8 }, { lat: 0, lon: 3, h: 8 }, { lat: 0, lon: 4, h: -10 }];
  const runs = splitUnderground(pts);
  assert.deepEqual(runs.map((r) => [r.under, r.pts.length]), [[true, 2], [false, 3], [true, 2]]);
  assert.equal(runs[1].pts[0], pts[1]);
  assert.deepEqual(splitUnderground([{ lat: 0, lon: 0 }, { lat: 1, lon: 1 }]).map((r) => r.under), [false]);
});

test('calque : lignes de l’itinéraire seulement, gabarit des rames, arrêts plus longs en correspondance', () => {
  assert.deepEqual([...routeLines({ segments: [{ mode: 'marche' }, { mode: 'metro', line: '4' }, { mode: 'metro', line: 'rer-b' }] })], ['4', 'rer-b']);
  assert.equal(routeLines(null).size, 0);
  assert.equal(trainSize('1').length, 90);
  assert.equal(trainSize('8').length, 75.5);       // MF : 5 voitures de 15,1 m
  assert.equal(trainSize('3bis').length, 45.3);    // navette : 3 voitures
  assert.ok(trainSize('rer-a').length > 200 && trainSize('rer-a').height > 4);
  const net = { stations: [{ name: 'Châtelet', lines: ['1', '4', '7', '11', '14', 'rer-a'] }, { name: 'Odéon', lines: ['4', '10'] }, { name: 'Cité', lines: ['4'] }] };
  const at = stationLinesOf(net);
  assert.equal(dwellAt({ name: 'Châtelet' }, P, at), P.dwellS + 25);
  assert.equal(dwellAt({ name: 'Odéon' }, P, at), P.dwellS + 8);
  assert.equal(dwellAt({ name: 'Cité' }, P, at), P.dwellS);
  assert.equal(dwellAt({ name: 'Cité' }, P), P.dwellS);
  // Fréquences par ligne : ligne 14 plus fréquente que la 10 en pointe ; branches de la 13 à deux fois le tronc.
  const peak = Date.parse('2026-12-01T07:30:00Z');
  assert.ok(headwayS('14', peak) < headwayS('10', peak));
  assert.equal(headwayS('13', peak), 240);
});

test('découpage : marches recalculées par les voies piétonnes, seule la partie empruntée affichée', async () => {
  const it = { segments: [
    { mode: 'marche', from: { lat: 48.85, lon: 2.35 }, to: { lat: 48.853, lon: 2.352 }, minutes: 5, km: 0.4, waypoints: [] },
    { mode: 'metro', line: '4', patternId: 'r9', fromKm: 1.2, toKm: 3.4, from: { lat: 48.853, lon: 2.352 }, to: { lat: 48.87, lon: 2.36 }, stops: [{ name: 'Châtelet' }, { name: 'Les Halles' }], minutes: 6 },
    { mode: 'marche', from: { lat: 48.87, lon: 2.36 }, to: { lat: 48.87, lon: 2.36001 }, minutes: 1, km: 0.001, waypoints: [] },
  ] };
  const asked = [];
  const road = (profile, from, to) => { asked.push([profile, from, to]); return Promise.resolve({ found: true, km: 0.52, minutes: 7, path: [[2.35, 48.85], [2.351, 48.851], [2.352, 48.853]] }); };
  const out = await refineWalks(it, road);
  assert.equal(asked.length, 1); // la marche de 1 m n'est pas demandée
  assert.equal(asked[0][0], 'pied');
  assert.equal(out.segments[0].minutes, 7);
  assert.ok(out.segments[0].routed && out.segments[0].waypoints.length === 1);
  assert.equal(out.segments[1].patternId, 'r9');
  assert.equal(out.segments[1].minutes, 6);
  const rides = routeRides(out);
  assert.deepEqual(rides, [{ line: '4', patternId: 'r9', fromKm: 1.2, toKm: 3.4, stops: ['Châtelet', 'Les Halles'] }]);
});

test('marche : départ → voie la plus proche → rues → voie de la gare → gare (points accrochés gardés)', () => {
  const a = { lat: 48.99, lon: 2.09 }, b = { lat: 49.0, lon: 2.1 };
  // Chemin OSRM : commence sur la rue la plus proche du départ (≈ 40 m), finit sur celle de la gare.
  const pts = [{ lat: 48.9903, lon: 2.0902 }, { lat: 48.995, lon: 2.095 }, { lat: 48.9997, lon: 2.0998 }];
  assert.deepEqual(walkWaypoints(a, b, pts), pts);
  // Points confondus avec le départ ou l'arrivée : retirés (pas de doublon).
  assert.deepEqual(walkWaypoints(a, b, [{ ...a }, pts[1], { ...b }]), [pts[1]]);
  assert.deepEqual(walkWaypoints(a, b, null), []);
});

test('rames à taille réelle : gabarit par ligne, voitures, pièces du modèle', () => {
  assert.equal(trainSize('14').length, 120);                 // MP14, 8 voitures
  assert.equal(trainSize('14').cars, 8);
  assert.equal(trainSize('rer-a').cars, 10);                 // MI09, 2 éléments de 5 voitures
  assert.ok(Math.abs(trainSize('tn-j').length - 112.5) < 0.1); // Z 50000 (Francilien)
  assert.equal(stockOf('rer-b').decks, 1);                   // MI79 : un niveau
  assert.equal(stockOf('rer-c').decks, 2);                   // Z2N : deux niveaux
  // Une voiture : rien ne dépasse le gabarit (longueur, largeur + portes, hauteur du rail au toit).
  for (const line of ['1', '8', 'rer-a', 'tn-j', 'tn-n']) {
    const s = stockOf(line);
    for (const role of ['head', 'mid', 'tail']) {
      for (const { size, at } of carParts(s, role)) {
        assert.ok(Math.abs(at[0]) + size[0] / 2 <= s.car / 2 + 0.01, `${line} ${role} longueur`);
        assert.ok(Math.abs(at[1]) + size[1] / 2 <= s.width / 2 + 0.11, `${line} ${role} largeur`);
        assert.ok(at[2] - size[2] / 2 >= -1e-9 && at[2] + size[2] / 2 <= s.height + 1e-9, `${line} ${role} hauteur`);
      }
    }
  }
  // Deux niveaux : deux bandeaux de vitres sur la caisse (hors cabine).
  const glassMid = (line) => carParts(stockOf(line), 'mid').filter((p) => p.color === 'glass').length;
  assert.equal(glassMid('rer-a'), 2);
  assert.equal(glassMid('8'), 1);
  // Cabines : en tête à l'avant (+X), en queue à l'arrière (−X).
  const cabX = (role) => carParts(stockOf('8'), role).filter((p) => p.color === 'front').map((p) => Math.sign(p.at[0]));
  assert.deepEqual(cabX('head'), [1]);
  assert.deepEqual(cabX('tail'), [-1]);
  assert.deepEqual(cabX('mid'), []);
  // Voitures en file derrière l'avant de la rame.
  const s = stockOf('8');
  assert.ok(Math.abs(carKm(10, 0, s) - (10 - 0.00755)) < 1e-9);
  assert.ok(carKm(10, 4, s) < carKm(10, 3, s));
});

test('plusieurs trajets en transports : du plus court au plus long, sans doublon, en écartant des lignes', () => {
  const noon = Date.parse('2026-12-01T11:00:00Z');
  const a = { lat: 48.8601, lon: 2.2995 }, b = { lat: 48.8509, lon: 2.3138 };
  // Lignes empruntées par un trajet, dans l'ordre.
  const linesOf = (it) => it.segments.filter((s) => s.mode === 'metro').map((s) => s.line).join('+');
  // Réseau de base : le plus court (ligne 1 puis 4) d'abord, puis les trajets sans la ligne 1 et sans la ligne 4.
  const base = routeMetroAlternatives(NET, a, b, noon);
  assert.equal(linesOf(base[0]), '1+4');
  assert.equal(base[0].totalMinutes, routeMetro(NET, a, b, noon).totalMinutes);
  assert.deepEqual(base.map(linesOf).sort(), ['1', '1+4', '4']);
  for (let i = 1; i < base.length; i++) assert.ok(base[i].totalMinutes >= base[i - 1].totalMinutes);
  const net2 = { lines: [...NET.lines, { id: '9', color: '#B6BD00', patterns: [mk('9', [S.A, S.E]), mk('9', [S.E, S.A])] }], stations: NET.stations.map((s) => (s.name === 'A' || s.name === 'E' ? { ...s, lines: [...s.lines, '9'] } : s)) };
  // Avec la ligne 9 : quatre trajets tous différents, rangés par durée croissante.
  const four = routeMetroAlternatives(net2, a, b, noon);
  assert.equal(four.length, 4);
  for (let i = 1; i < four.length; i++) assert.ok(four[i].totalMinutes >= four[i - 1].totalMinutes);
  assert.equal(new Set(four.map(linesOf)).size, 4);
  assert.ok(four.map(linesOf).includes('9'));
  // Une ligne écartée n'est plus empruntée ; `max` borne la liste ; hors zone : liste vide.
  assert.ok(routeMetro(net2, a, b, noon, undefined, new Set(['9'])).segments.every((s) => s.line !== '9'));
  assert.equal(routeMetroAlternatives(net2, a, b, noon, 1).length, 1);
  assert.deepEqual(routeMetroAlternatives(NET, { lat: 45.76, lon: 4.83 }, S.C, noon), []);
});

test('quatre trajets au plus par façon de se déplacer, du plus court au plus long', async () => {
  const a = { lat: 48.85, lon: 2.35 }, b = { lat: 48.86, lon: 2.36 };
  const path = [[2.35, 48.85], [2.355, 48.855], [2.36, 48.86]];
  // Le serveur rend le trajet le plus rapide et quatre variantes, dans le désordre.
  const road = (profile, from, to, n) => Promise.resolve({ found: true, km: 2, minutes: 9, path, alternatives: n > 1 ? [{ km: 3, minutes: 14, path }, { km: 2.2, minutes: 7, path }, { km: 4, minutes: 20, path }, { km: 5, minutes: 30, path }] : [] });
  const velo = await planTrajets('leger', a, b, { road });
  assert.equal(MAX_TRAJETS, 4);
  assert.deepEqual(velo.map((it) => it.totalMinutes), [7, 9, 14, 20]);
  assert.ok(velo.every((it) => it.segments.length === 1 && it.segments[0].mode === 'velo'));
  assert.equal(velo[0].totalKm, 2.2);
  // Voiture : même règle ; `max` réduit la liste.
  assert.deepEqual((await planTrajets('rapide', a, b, { road, max: 2 })).map((it) => it.totalMinutes), [7, 9]);
  // Sans gare proche : les trajets à pied par les rues.
  const pied = await planTrajets('aucun', a, b, { network: { lines: [], stations: [] }, road });
  assert.equal(pied.length, 4);
  assert.ok(pied.every((it) => it.segments[0].mode === 'marche'));
  // Serveur injoignable : un seul trajet, estimé à vol d'oiseau.
  const est = await planTrajets('rapide', a, b, { road: () => Promise.reject(new Error('hors ligne')) });
  assert.equal(est.length, 1);
  assert.ok(est[0].segments[0].estimated);
  // Tri : par durée, puis par distance à durée égale ; les trajets vides sont retirés.
  const seg = (minutes, km) => ({ segments: [{ mode: 'velo', minutes, km }] });
  assert.deepEqual(sortTrajets([seg(10, 5), seg(4, 1), { segments: [] }, seg(10, 3), null]).map((it) => [it.totalMinutes, it.totalKm]), [[4, 1], [10, 3], [10, 5]]);
});

test('transports et marche mêlés : chaque marche est demandée une seule fois au serveur', async () => {
  const noon = Date.parse('2026-12-01T11:00:00Z');
  const a = { lat: 48.8601, lon: 2.2995 }, b = { lat: 48.8509, lon: 2.3138 };
  const net2 = { lines: [...NET.lines, { id: '9', color: '#B6BD00', patterns: [mk('9', [S.A, S.E]), mk('9', [S.E, S.A])] }], stations: NET.stations.map((s) => (s.name === 'A' || s.name === 'E' ? { ...s, lines: [...s.lines, '9'] } : s)) };
  const calls = [];
  const road = (profile, from, to, n) => { calls.push(`${from.lat},${from.lon}>${to.lat},${to.lon}|${n}`); return Promise.resolve({ found: false }); };
  const list = await planTrajets('aucun', a, b, { network: net2, road, ms: noon });
  // Quatre trajets au plus (transports, et marche puisque les lieux sont proches), rangés par durée.
  assert.equal(list.length, 4);
  for (let i = 1; i < list.length; i++) assert.ok(list[i].totalMinutes >= list[i - 1].totalMinutes);
  assert.ok(list.some((it) => it.segments.some((s) => s.mode === 'metro')));
  // Plusieurs trajets partagent une marche (même départ, même station) : elle n'est demandée qu'une fois.
  assert.equal(new Set(calls).size, calls.length);
  // Le trajet à pied de bout en bout est demandé avec ses variantes (4 trajets).
  assert.ok(calls.includes(`${a.lat},${a.lon}>${b.lat},${b.lon}|4`));
});

test('repères Départ et Arrivée : cachés de loin, avant de se superposer', () => {
  // Trajet de 5 km dans Paris : noms jusqu'à 85 km d'altitude, repères jusqu'à 1 700 km.
  assert.deepEqual(routeLabelRanges(5_000), { labelsM: 85_000, marksM: 1_700_000 });
  // Trajet très court ou distance illisible : noms au moins jusqu'à 3 km, repères jusqu'à 60 km.
  assert.deepEqual(routeLabelRanges(20), { labelsM: 3_000, marksM: 60_000 });
  assert.deepEqual(routeLabelRanges(NaN), { labelsM: 3_000, marksM: 60_000 });
  // Long trajet : les repères ne restent jamais au-delà de 3 000 km (la Terre entière tient alors à l'écran).
  assert.equal(routeLabelRanges(800_000).marksM, 3_000_000);
  // Les noms disparaissent toujours avant les repères.
  for (const span of [0, 100, 5_000, 80_000, 2_000_000]) assert.ok(routeLabelRanges(span).labelsM <= routeLabelRanges(span).marksM || routeLabelRanges(span).marksM === 3_000_000);
});
