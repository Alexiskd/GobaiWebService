/**
 * Mouvement des rames du métro : temps entre deux stations d'après la distance à parcourir, position d'une rame à
 * chaque instant, fréquences de passage selon l'heure de Paris. Fonctions pures (testées dans metro.test.js).
 *
 * Temps entre deux stations (profil trapézoïdal) : la rame accélère (a) jusqu'à sa vitesse de pointe (vmax), roule,
 * puis freine (d) jusqu'à l'arrêt. Si l'interstation est trop courte pour atteindre vmax, la rame freine dès qu'elle a
 * atteint la vitesse de pointe possible v = √(2·D·a·d / (a + d)) : profil triangulaire.
 *   - D ≥ vmax²/2a + vmax²/2d : t = vmax/a + vmax/d + (D − vmax²/2a − vmax²/2d) / vmax
 *   - sinon                   : t = v/a + v/d
 * À chaque station : arrêt de `dwellS` secondes (montée et descente des voyageurs).
 * Ordres de grandeur (Paris) : interstation moyenne ≈ 560 m → ≈ 55 s de roulage + 25 s d'arrêt ; vitesse commerciale
 * ≈ 25 à 30 km/h ; ligne 14 (automatique, interstations longues) ≈ 40 km/h.
 */

/** Profils des rames : accélération et freinage (m/s²), vitesse de pointe (m/s), arrêt en station (s). */
export const PROFILES = Object.freeze({
  // Lignes classiques (MF 67, MF 77, MF 01, MP 89).
  standard: { accel: 1.0, decel: 1.0, vmax: 70 / 3.6, dwellS: 25 },
  // Lignes automatiques 1 et 4 (MP 05, MP 89 CA) : accélération plus franche, arrêts plus courts.
  auto: { accel: 1.2, decel: 1.2, vmax: 70 / 3.6, dwellS: 20 },
  // Ligne 14 et Grand Paris Express (MP 14) : interstations longues, 80 km/h.
  express: { accel: 1.3, decel: 1.3, vmax: 80 / 3.6, dwellS: 22 },
  // RER (MI 09, MI 2N, Z 50000) : 120 km/h, arrêts plus longs.
  rer: { accel: 0.9, decel: 0.9, vmax: 120 / 3.6, dwellS: 40 },
  // Transilien (Francilien, Regio 2N) : 140 km/h, interstations longues en grande banlieue.
  transilien: { accel: 0.75, decel: 0.8, vmax: 140 / 3.6, dwellS: 45 },
});

/** Mode d'une ligne d'après son identifiant : « 7 » → metro, « rer-a » → rer, « tn-h » → transilien. */
export const lineMode = (line) => { const id = String(line).toLowerCase(); return id.startsWith('rer-') ? 'rer' : id.startsWith('tn-') ? 'transilien' : 'metro'; };

/** Nom court d'une ligne : « M7 », « RER A », « Ligne H ». */
export function lineLabel(line) {
  const id = String(line ?? '');
  const mode = lineMode(id);
  if (mode === 'rer') return `RER ${id.slice(4).toUpperCase()}`;
  if (mode === 'transilien') return `Ligne ${id.slice(3).toUpperCase()}`;
  return /^\d/.test(id) ? `M${id}` : id;
}

/** Clé d'une station d'après son nom (même règle que stationKey de metro.live.js). */
const keyOf = (name) => String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Nombre de lignes de chaque station d'un réseau (clé de station → nombre), calculé une fois par réseau. */
const LINES_AT = new WeakMap();
export function stationLinesOf(network) {
  let m = network ? LINES_AT.get(network) : null;
  if (!m && network) {
    m = new Map((network.stations ?? []).map((s) => [keyOf(s.name), (s.lines ?? []).length]));
    LINES_AT.set(network, m);
  }
  return m ?? null;
}

/**
 * Arrêt en station (s) : celui du profil, plus long dans les grandes correspondances (plus de voyageurs qui montent
 * et descendent) : +8 s à deux lignes, +15 s à trois ou quatre, +25 s au-delà (Châtelet, Gare du Nord…).
 */
export function dwellAt(stop, p, linesAt = null) {
  const n = linesAt?.get(keyOf(stop?.name)) ?? 1;
  return p.dwellS + (n >= 5 ? 25 : n >= 3 ? 15 : n === 2 ? 8 : 0);
}

/** Profil d'une ligne. */
export function profileOf(line) {
  const id = String(line).toLowerCase();
  const mode = lineMode(id);
  if (mode !== 'metro') return PROFILES[mode];
  if (id === '14' || Number(id) >= 15) return PROFILES.express;
  if (id === '1' || id === '4') return PROFILES.auto;
  return PROFILES.standard;
}

/** Temps de roulage (s) pour parcourir `dM` mètres d'une station à la suivante. */
export function hopTimeS(dM, p = PROFILES.standard) {
  if (!(dM > 0)) return 0;
  const dAcc = (p.vmax * p.vmax) / (2 * p.accel), dDec = (p.vmax * p.vmax) / (2 * p.decel);
  if (dM >= dAcc + dDec) return p.vmax / p.accel + p.vmax / p.decel + (dM - dAcc - dDec) / p.vmax;
  const v = Math.sqrt((2 * dM * p.accel * p.decel) / (p.accel + p.decel));
  return v / p.accel + v / p.decel;
}

/** Distance parcourue (m) au bout de `t` secondes d'une interstation de `dM` mètres (même profil). */
export function hopDistanceAt(dM, t, p = PROFILES.standard) {
  const T = hopTimeS(dM, p);
  if (t <= 0) return 0;
  if (t >= T) return dM;
  const dAcc = (p.vmax * p.vmax) / (2 * p.accel), dDec = (p.vmax * p.vmax) / (2 * p.decel);
  // Vitesse de pointe atteinte sur cette interstation.
  const vTop = dM >= dAcc + dDec ? p.vmax : Math.sqrt((2 * dM * p.accel * p.decel) / (p.accel + p.decel));
  const tAcc = vTop / p.accel, tDec = vTop / p.decel, tCruise = T - tAcc - tDec;
  if (t <= tAcc) return 0.5 * p.accel * t * t;
  const sAcc = 0.5 * p.accel * tAcc * tAcc;
  if (t <= tAcc + tCruise) return sAcc + vTop * (t - tAcc);
  const tb = T - t; // temps restant avant l'arrêt
  return dM - 0.5 * p.decel * tb * tb;
}

/** Vitesse moyenne de roulage (km/h) sur une interstation, arrêt non compris. */
export const hopSpeedKmh = (dM, p) => (dM / Math.max(1e-6, hopTimeS(dM, p))) * 3.6;

/**
 * Horaire d'une mission : pour chaque arrêt, l'heure d'arrivée et de départ (s depuis le départ du terminus).
 * `stops` : [{ km }] dans l'ordre. Renvoie { arr: [], dep: [], total } (total = arrivée au terminus).
 */
export function timetable(stops, p, linesAt = null) {
  const arr = [0], dep = [0];
  for (let i = 1; i < stops.length; i++) {
    const dM = Math.max(0, (stops[i].km - stops[i - 1].km) * 1000);
    arr.push(dep[i - 1] + hopTimeS(dM, p));
    dep.push(i === stops.length - 1 ? arr[i] : arr[i] + dwellAt(stops[i], p, linesAt));
  }
  return { arr, dep, total: arr[arr.length - 1] };
}

/**
 * Kilomètre d'une rame partie du terminus depuis `tau` secondes : à quai pendant les arrêts, en mouvement (profil
 * trapézoïdal) entre deux stations. Renvoie { km, stop (indice de la station à quai, ou -1), next (station suivante) }.
 */
export function kmAt(stops, tt, tau, p) {
  if (tau <= 0) return { km: stops[0].km, stop: 0, next: 1 };
  if (tau >= tt.total) return { km: stops[stops.length - 1].km, stop: stops.length - 1, next: -1 };
  // Recherche dichotomique du dernier départ avant tau.
  let lo = 0, hi = stops.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tt.arr[mid] <= tau) lo = mid; else hi = mid - 1; }
  if (tau <= tt.dep[lo]) return { km: stops[lo].km, stop: lo, next: lo + 1 };
  const dM = (stops[lo + 1].km - stops[lo].km) * 1000;
  return { km: stops[lo].km + hopDistanceAt(dM, tau - tt.dep[lo], p) / 1000, stop: -1, next: lo + 1 };
}

/** Point d'un tracé au kilomètre `km` : { lon, lat, h, heading (degrés, depuis le nord) }. */
export function pointAtKm(path, pathKm, km) {
  const n = path.length;
  if (km <= pathKm[0]) return { lon: path[0][0], lat: path[0][1], h: path[0][2], heading: headingDeg(path[0], path[1]) };
  if (km >= pathKm[n - 1]) return { lon: path[n - 1][0], lat: path[n - 1][1], h: path[n - 1][2], heading: headingDeg(path[n - 2], path[n - 1]) };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pathKm[mid] <= km) lo = mid; else hi = mid; }
  const span = pathKm[hi] - pathKm[lo] || 1, t = (km - pathKm[lo]) / span, a = path[lo], b = path[hi];
  return { lon: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t, h: a[2] + (b[2] - a[2]) * t, heading: headingDeg(a, b) };
}

function headingDeg(a, b) {
  const k = Math.cos((a[1] * Math.PI) / 180);
  return ((Math.atan2((b[0] - a[0]) * k, b[1] - a[1]) * 180) / Math.PI + 360) % 360;
}

/**
 * Heure de Paris (fuseau Europe/Paris, quel que soit l'appareil) : { day (0 = dimanche), seconds (depuis minuit) }.
 */
let PARIS_FMT = null;
export function parisClock(ms) {
  // Formateur créé une fois (coûteux à construire, appelé à chaque image).
  PARIS_FMT ??= new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const parts = PARIS_FMT.formatToParts(new Date(ms));
  const get = (t) => parts.find((p) => p.type === t)?.value ?? '0';
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { day, seconds: Number(get('hour')) * 3600 + Number(get('minute')) * 60 + Number(get('second')) };
}

/** Début du service (5 h 30) et fin (1 h 15, ou 2 h 15 les nuits du vendredi et du samedi), en s depuis minuit. */
export const SERVICE_START_S = 5.5 * 3600;

/**
 * Journée de service à un instant : { serviceS (s écoulées depuis 5 h 30), endS (fin du service, même repère),
 * day (jour de la journée de service), open (des départs ont encore lieu) }. Après minuit, on reste sur la journée
 * de la veille jusqu'à la fin du service.
 */
export function serviceDay(ms) {
  const { day, seconds } = parisClock(ms);
  // Entre minuit et 5 h 30 : journée de service de la veille.
  const before = seconds < SERVICE_START_S;
  const svcDay = before ? (day + 6) % 7 : day;
  const serviceS = before ? seconds + 24 * 3600 - SERVICE_START_S : seconds - SERVICE_START_S;
  // Nuits du vendredi au samedi et du samedi au dimanche : jusqu'à 2 h 15, sinon 1 h 15.
  const endClock = (svcDay === 5 || svcDay === 6 ? 2.25 : 1.25) * 3600;
  const endS = endClock + 24 * 3600 - SERVICE_START_S;
  return { serviceS, endS, day: svcDay, open: serviceS < endS };
}

/**
 * Intervalles des lignes de métro (minutes) : [pointe en semaine, journée en semaine, soirée après 21 h, fin de
 * soirée après 23 h]. Ordres de grandeur des fréquences publiées par la RATP ; le week-end, la journée est 25 % plus
 * espacée. Lignes 7 et 13 : chaque mission est une branche, donc deux fois l'intervalle du tronc commun.
 */
export const METRO_HEADWAYS = Object.freeze({
  '1': [1.75, 3, 4, 6], '2': [2, 3.5, 5, 8], '3': [2.5, 4, 6, 8], '3bis': [5, 6, 8, 10], '4': [1.75, 3, 4, 6],
  '5': [2.5, 4, 6, 8], '6': [2.5, 4, 6, 8], '7': [2.5, 4, 6, 8], '7bis': [5, 6, 8, 10], '8': [2.5, 4, 6, 8],
  '9': [2, 3.5, 5, 8], '10': [3.5, 5, 7, 10], '11': [2.5, 4, 5, 8], '12': [2.5, 4, 6, 8], '13': [2, 4, 6, 8],
  '14': [1.5, 2.5, 3.5, 6],
});
/** Lignes à branches : intervalle d'une mission = deux fois celui du tronc commun. */
const BRANCHED = new Set(['7', '13']);

/**
 * Intervalle entre deux rames (s) à cet instant, horaires théoriques : heures de pointe en semaine (7 h 30–9 h 30,
 * 17 h–19 h 30), journée, soirée (après 21 h), fin de soirée (après 23 h), ligne par ligne (METRO_HEADWAYS).
 */
export function headwayS(line, ms) {
  const { day, seconds } = parisClock(ms);
  const h = seconds / 3600;
  const weekday = day >= 1 && day <= 5;
  const peak = weekday && ((h >= 7.5 && h < 9.5) || (h >= 17 && h < 19.5));
  const id = String(line).toLowerCase();
  const mode = lineMode(id);
  // RER et Transilien : intervalle de chaque mission (branche), pas du tronc commun.
  if (mode !== 'metro') {
    const rer = mode === 'rer';
    const m = h >= 23 || h < 5.5 ? (rer ? 30 : 60) : h >= 21 ? (rer ? 20 : 30) : peak ? (rer ? 10 : 15) : (rer ? 15 : 30);
    return m * 60;
  }
  const t = METRO_HEADWAYS[id] ?? (Number(id) >= 15 ? [3, 4, 6, 8] : [2.5, 4, 6, 8]);
  let min = h >= 23 || h < 5.5 ? t[3] : h >= 21 ? t[2] : peak ? t[0] : t[1] * (weekday ? 1 : 1.25);
  if (BRANCHED.has(id)) min *= 2;
  return min * 60;
}

/**
 * Rames d'une mission à cet instant (horaires théoriques) : une rame part du terminus toutes les `headwayS`
 * secondes depuis l'ouverture, décalées de `offsetS` (recalage sur le temps réel : metro.live.js) ; renvoie pour
 * chacune le temps écoulé depuis son départ. Aucune nouvelle rame après la fin du service ; les rames déjà parties
 * terminent leur course.
 */
export function trainsOnPattern(tt, ms, line, offsetS = 0) {
  const svc = serviceDay(ms);
  const h = headwayS(line, ms);
  const out = [];
  if (svc.serviceS < 0) return out;
  const off = ((offsetS % h) + h) % h;
  // Départ le plus récent (off + multiple de h), puis les rames parties avant, tant qu'elles roulent.
  const last = Math.min(svc.serviceS, svc.endS);
  for (let dep = off + Math.floor((last - off) / h) * h; dep >= 0; dep -= h) {
    const tau = svc.serviceS - dep;
    if (tau > tt.total) break;
    if (tau >= 0) out.push(tau);
  }
  return out;
}
