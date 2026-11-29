// Pays et continents de la Lune : un découpage imaginaire, dessiné comme une vraie carte politique.
//
//  - Continents : neuf grandes régions calquées sur la géographie réelle de la Lune (Océan des Tempêtes, Mer des
//    Pluies, mers de l'Est, hautes terres du Sud, bassin Pôle Sud-Aitken, face cachée…). Chaque continent a plusieurs
//    « germes » posés sur ses grands reliefs : un point de la Lune revient au continent du germe le plus proche.
//  - Pays : les nations qui ont posé une sonde. Chaque point revient au pays du site d'alunissage le plus proche.
//
// Pour que les frontières ressemblent à de vraies frontières (et non aux lignes droites d'un diagramme de Voronoï),
// le point est d'abord légèrement déplacé par un bruit fractal fixe (déformation du domaine) : les bords serpentent.
// Le déplacement est nul sur les sites et les germes et grandit avec la distance (au plus 60 % de celle-ci) : chaque
// site reste toujours dans son propre pays. Le découpage est ensuite fait sur une grille de 1°, les morceaux trop
// petits (enclaves, éclats) sont rendus au voisin, et les bords sont suivis, allégés puis lissés (courbes de Chaikin
// sur la sphère) : des contours nets, continus, qui se rejoignent aux points triples.
//
// Les noms des pays et des continents sont inventés ; leur « descendance sémantique » suit l'histoire de leur nom.
// Les sites, missions et fusées sont réels. Fonctions pures, résultats gardés (calculés une fois), testées dans
// moonCountries.test.jsx.

// Importe les couleurs des pays, prises dans la palette Orbite.
import { MOON_COUNTRY_COLORS } from '../../../Fairing/theme/palette.js';
// Importe les lieux de la Lune (les sites d'alunissage en font partie).
import { MOON_FEATURES } from './moonFeatures.jsx';

/**
 * Les pays lunaires. Pour chacun : sa nation terrestre, les fusées qui ont posé ses sondes, ses missions (préfixes
 * des noms de sites), sa capitale (un site réel) et la descendance sémantique de son nom, du plus ancien au plus récent.
 */
// Déclare et exporte les pays lunaires (début).
export const MOON_COUNTRIES = [
  // Apollonie : les alunissages américains.
  {
    id: 'apollonie', name: 'Apollonie', earth: 'États-Unis', color: MOON_COUNTRY_COLORS.apollonie,
    rockets: ['Saturn V', 'Atlas-Centaur', 'Falcon 9'], missions: ['Apollo', 'Surveyor', 'IM-', 'Blue Ghost'],
    capital: { name: 'Tranquillité', site: 'Apollo 11' },
    descent: [
      { term: 'Ἀπόλλων (Apollon)', meaning: 'dieu grec de la lumière et des arts' },
      { term: 'programme Apollo', meaning: 'NASA, 1961 : six équipages posés de 1969 à 1972' },
      { term: 'Apollonie', meaning: '« terre d’Apollon »' },
    ],
  },
  // Lunovie : les alunissages soviétiques.
  {
    id: 'lunovie', name: 'Lunovie', earth: 'URSS / Russie', color: MOON_COUNTRY_COLORS.lunovie,
    rockets: ['Molniya', 'Proton'], missions: ['Luna', 'Lunokhod'],
    capital: { name: 'Descensus', site: 'Luna 9' },
    descent: [
      { term: '*leuk-', meaning: 'racine indo-européenne « lumière »' },
      { term: 'lūna (latin)', meaning: '« la lumineuse », la Lune' },
      { term: 'луна (russe)', meaning: 'la Lune, nom du programme Luna (1959-1976)' },
      { term: 'Lunovie', meaning: '« pays de Luna »' },
    ],
  },
  // Guanghanie : les alunissages chinois.
  {
    id: 'guanghanie', name: 'Guanghanie', earth: 'Chine', color: MOON_COUNTRY_COLORS.guanghanie,
    rockets: ['Longue Marche 3B', 'Longue Marche 5'], missions: ['Chang’e', "Chang'e"],
    capital: { name: 'Tianhe', site: 'Chang’e 4' },
    descent: [
      { term: '嫦娥 (Cháng’é)', meaning: 'déesse qui s’enfuit sur la Lune' },
      { term: '廣寒宮 (Guǎnghán gōng)', meaning: '« palais du vaste froid », sa demeure lunaire' },
      { term: 'programme Chang’e', meaning: 'CNSA, 2007 : quatre alunissages de 2013 à 2024' },
      { term: 'Guanghanie', meaning: '« pays du palais de Guanghan »' },
    ],
  },
  // Chandrapur : l'alunissage indien.
  {
    id: 'chandrapur', name: 'Chandrapur', earth: 'Inde', color: MOON_COUNTRY_COLORS.chandrapur,
    rockets: ['LVM3'], missions: ['Chandrayaan'],
    capital: { name: 'Shiv Shakti', site: 'Chandrayaan-3' },
    descent: [
      { term: 'candra (sanskrit)', meaning: '« ce qui brille », la Lune' },
      { term: 'Chandrayaan', meaning: 'candra + yāna « véhicule » : « véhicule lunaire » (ISRO)' },
      { term: 'Chandrapur', meaning: 'candra + pura « cité » : « cité de la Lune »' },
    ],
  },
  // Kaguyakuni : l'alunissage japonais.
  {
    id: 'kaguyakuni', name: 'Kaguyakuni', earth: 'Japon', color: MOON_COUNTRY_COLORS.kaguyakuni,
    rockets: ['H-IIA'], missions: ['SLIM'],
    capital: { name: 'Shioli', site: 'SLIM' },
    descent: [
      { term: 'かぐや姫 (Kaguya-hime)', meaning: 'princesse venue de la Lune, Conte du coupeur de bambous' },
      { term: 'Kaguya (SELENE)', meaning: 'sonde lunaire japonaise, 2007' },
      { term: 'Kaguyakuni', meaning: 'Kaguya + 国 kuni « pays » : « pays de Kaguya »' },
    ],
  },
// Fin des pays.
];

/**
 * Les continents lunaires : neuf grandes régions calquées sur la géographie réelle. Pour chacun : son nom, la région
 * réelle qu'il couvre, l'endroit de son nom [lon, lat] et ses germes [lon, lat] (posés sur ses mers, bassins et
 * hautes terres ; plusieurs germes donnent au continent sa forme).
 */
// Déclare et exporte les continents lunaires (début).
export const MOON_CONTINENTS = [
  // Procellarie : l'Océan des Tempêtes, la plus grande mer de la Lune.
  { id: 'procellarie', name: 'Procellarie', region: 'Océan des Tempêtes', label: [-52, 14], seeds: [[-57, 18], [-48, -2], [-38, 12], [-62, 32]] },
  // Imbrie : la Mer des Pluies et la Mer du Froid, au nord de la face visible.
  { id: 'imbrie', name: 'Imbrie', region: 'Mer des Pluies, Mer du Froid', label: [-14, 38], seeds: [[-16, 33], [-22, 52], [5, 58], [-2, 42]] },
  // Tranquillie : les mers de l'Est (Sérénité, Tranquillité, Crises, Fécondité).
  { id: 'tranquillie', name: 'Tranquillie', region: 'Mers de la Sérénité, de la Tranquillité et des Crises', label: [30, 16], seeds: [[17, 28], [31, 8], [59, 17], [50, -6]] },
  // Nubérie : la Mer des Nuées et la Mer des Humeurs, au sud-ouest.
  { id: 'nuberie', name: 'Nubérie', region: 'Mer des Nuées, Mer des Humeurs', label: [-22, -20], seeds: [[-17, -21], [-39, -24], [-6, -10]] },
  // Australe : les hautes terres du Sud (Tycho, Mer du Nectar) jusqu'au pôle Sud de la face visible.
  { id: 'australe', name: 'Australe', region: 'Hautes terres du Sud, Tycho, Mer du Nectar', label: [8, -42], seeds: [[-11, -43], [34, -16], [22, -45], [0, -66], [45, -62]] },
  // Orientalie : le bassin Oriental, au bord ouest.
  { id: 'orientalie', name: 'Orientalie', region: 'Bassin Oriental', label: [-95, -20], seeds: [[-95, -20], [-88, 18], [-100, -45]] },
  // Marginie : les mers du bord est (Smythii, Marginis) et la face cachée qui les prolonge.
  { id: 'marginie', name: 'Marginie', region: 'Mers du Bord et de Smyth', label: [98, -2], seeds: [[87, 2], [105, -25], [115, 12]] },
  // Aitkénie : le bassin Pôle Sud-Aitken, le plus grand cratère de la Lune.
  { id: 'aitkenie', name: 'Aitkénie', region: 'Bassin Pôle Sud-Aitken', label: [-170, -50], seeds: [[-170, -53], [160, -45], [-145, -38], [180, -75]] },
  // Boréalie : les hautes terres de la face cachée (Hertzsprung, Moscoviense, Korolev).
  { id: 'borealie', name: 'Boréalie', region: 'Hautes terres de la face cachée', label: [-170, 25], seeds: [[147, 27], [-129, 2], [-157, -4], [-165, 45], [165, 60], [-110, 60], [140, 0]] },
// Fin des continents.
];

/** Pays lunaire d'un site d'alunissage, d'après le nom de sa mission (préfixe), ou null. */
// Déclare et exporte countryOfSite : le nom du site (début).
export function countryOfSite(name) {
  // Premier pays dont une mission commence le nom.
  return MOON_COUNTRIES.find((c) => c.missions.some((m) => String(name).startsWith(m))) ?? null;
// Fin de countryOfSite.
}

// Degrés → radians.
const RAD = Math.PI / 180;
/** Point de la sphère unité d'une longitude et d'une latitude (degrés). */
// toVec : longitude et latitude (début).
const toVec = (lon, lat) => {
  // En radians.
  const l = lon * RAD, p = lat * RAD;
  // Coordonnées.
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
// Fin de toVec.
};
/** Longitude et latitude (degrés) d'un point de la sphère. */
// toLonLat : le point (début).
const toLonLat = ([x, y, z]) => [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD];
// Produit scalaire.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Vecteur normé.
const norm = (a) => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };

/** Sites d'alunissage rattachés à un pays : [{ name, lon, lat, country, v }]. */
// Déclare et exporte landingSites : les lieux de la Lune (début).
export function landingSites(features = MOON_FEATURES) {
  // Sites d'alunissage dont le pays est connu, avec leur point sur la sphère.
  return features.filter((f) => f.type === 'landing').map((f) => ({ name: f.name, lon: f.lon, lat: f.lat, country: countryOfSite(f.name)?.id ?? null, v: toVec(f.lon, f.lat) })).filter((s) => s.country);
// Fin de landingSites.
}

/** Germes des continents : [{ id, v }]. */
// continentSeeds (début).
const continentSeeds = () => MOON_CONTINENTS.flatMap((c) => c.seeds.map(([lon, lat]) => ({ id: c.id, v: toVec(lon, lat) })));

/**
 * Bruit fractal fixe sur la sphère : somme d'ondes planes de fréquences croissantes (amplitude f^−0,7 : des méandres à toutes les échelles), directions et
 * phases tirées d'une graine. Valeur typique ±1 (somme normée, ×2,5 : les ondes se compensent en moyenne). Mêmes frontières à chaque chargement.
 */
// makeNoise : la graine, le nombre d'ondes et les fréquences extrêmes (début).
function makeNoise(seed, count = 8, fMin = 3, fMax = 40) {
  // Générateur pseudo-aléatoire (mulberry32).
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // Ondes : direction, fréquence, amplitude, phase.
  const waves = Array.from({ length: count }, (_, i) => {
    const f = fMin * (fMax / fMin) ** (i / Math.max(1, count - 1));
    return { d: norm([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]), f, a: f ** -0.7, ph: rnd() * Math.PI * 2 };
  });
  // Somme des amplitudes (normalisation).
  const total = waves.reduce((t, w) => t + w.a, 0);
  // La fonction de bruit.
  return (p) => { let v = 0; for (const w of waves) v += w.a * Math.sin(w.f * dot(w.d, p) + w.ph); return (2.5 * v) / total; };
// Fin de makeNoise.
}

/**
 * Classeur d'un découpage : pour un point de la sphère, l'identifiant du germe le plus proche après déformation du
 * domaine. La déformation vaut au plus `maxDeg` degrés et au plus `ratio` × la distance au germe le plus proche : nulle
 * sur un germe, qui reste donc toujours dans sa propre région.
 */
// makeClassifier : les germes [{ id, v }], le déplacement maximal (degrés), le rapport et la graine (début).
function makeClassifier(seeds, maxDeg, ratio, seed) {
  // Trois bruits indépendants (x, y, z du déplacement).
  const nx = makeNoise(seed), ny = makeNoise(seed + 101), nz = makeNoise(seed + 202);
  // Déplacement maximal en radians (corde ≈ angle).
  const maxRad = maxDeg * RAD;
  // Germe le plus proche d'un point : [indice, produit scalaire].
  const nearest = (p) => { let bi = 0, bd = -2; for (let i = 0; i < seeds.length; i++) { const d = dot(p, seeds[i].v); if (d > bd) { bd = d; bi = i; } } return [bi, bd]; };
  // Le classeur (début).
  return (p) => {
    // Distance angulaire au germe le plus proche.
    const dist = Math.acos(Math.max(-1, Math.min(1, nearest(p)[1])));
    // Amplitude du déplacement en ce point.
    const amp = Math.min(maxRad, ratio * dist);
    // Point déplacé, ramené sur la sphère.
    const q = amp > 0 ? norm([p[0] + amp * nx(p), p[1] + amp * ny(p), p[2] + amp * nz(p)]) : p;
    // Identifiant du germe le plus proche du point déplacé.
    return seeds[nearest(q)[0]].id;
  // Fin du classeur.
  };
// Fin de makeClassifier.
}

/** Pas de la grille du découpage (degrés). */
export const GRID_STEP = 1;

/**
 * Grille d'un découpage : chaque case (pas `step`) reçoit un identifiant, puis les morceaux plus petits que `minShare`
 * de la surface de la Lune sont rendus à leur voisin le plus présent (sauf ceux qui portent un germe protégé).
 * Renvoie { w, h, step, ids, cells } (cells : indice de l'identifiant par case).
 */
// buildGrid : le classeur, la part minimale, les points protégés et le pas (début).
function buildGrid(classify, minShare, protectedPts, step = GRID_STEP) {
  // Taille de la grille.
  const w = Math.round(360 / step), h = Math.round(180 / step);
  // Identifiants rencontrés et indices des cases.
  const ids = [], index = new Map(), cells = new Int16Array(w * h);
  // Classement de chaque case (centre de la case).
  for (let j = 0; j < h; j++) {
    const lat = 90 - (j + 0.5) * step;
    for (let i = 0; i < w; i++) {
      const id = classify(toVec(-180 + (i + 0.5) * step, lat));
      let k = index.get(id); if (k === undefined) { k = ids.length; ids.push(id); index.set(id, k); }
      cells[j * w + i] = k;
    }
  }
  // Surface d'une case de la rangée j (part de la sphère).
  const area = (j) => (Math.sin((90 - j * step) * RAD) - Math.sin((90 - (j + 1) * step) * RAD)) / (2 * w);
  // Cases protégées (sites, germes).
  const guard = new Uint8Array(w * h);
  for (const [lon, lat] of protectedPts) {
    const i = Math.min(w - 1, Math.max(0, Math.floor((lon + 180) / step))), j = Math.min(h - 1, Math.max(0, Math.floor((90 - lat) / step)));
    guard[j * w + i] = 1;
  }
  // Voisins d'une case (4-voisinage, la longitude fait le tour).
  const around = (c, out) => { const j = (c / w) | 0, i = c - j * w; out.length = 0; out.push(j * w + ((i + 1) % w), j * w + ((i - 1 + w) % w)); if (j > 0) out.push(c - w); if (j < h - 1) out.push(c + w); return out; };
  // Deux passes de nettoyage (début).
  const seen = new Int32Array(w * h), nb = [];
  for (let pass = 1; pass <= 2; pass++) {
    seen.fill(0);
    for (let start = 0; start < w * h; start++) {
      if (seen[start]) continue;
      // Morceau d'un seul tenant (parcours en largeur).
      const lab = cells[start], comp = [start]; seen[start] = 1;
      let size = 0, guarded = false;
      for (let q = 0; q < comp.length; q++) {
        const c = comp[q]; size += area((c / w) | 0); guarded ||= guard[c] === 1;
        for (const n of around(c, nb)) if (!seen[n] && cells[n] === lab) { seen[n] = 1; comp.push(n); }
      }
      // Assez grand ou protégé : gardé.
      if (size >= minShare || guarded) continue;
      // Sinon : rendu au voisin le plus présent sur son bord.
      const votes = new Map();
      for (const c of comp) for (const n of around(c, nb)) if (cells[n] !== lab) votes.set(cells[n], (votes.get(cells[n]) || 0) + 1);
      let best = lab, bv = 0; for (const [k, v] of votes) if (v > bv) { bv = v; best = k; }
      for (const c of comp) cells[c] = best;
    }
  }
  // Fin du nettoyage.
  return { w, h, step, ids, cells };
// Fin de buildGrid.
}

/** Identifiant d'une grille en un point (longitude, latitude). */
// gridAt : la grille et le point (début).
function gridAt(g, lon, lat) {
  // Case du point (longitude ramenée dans [−180, 180[).
  const L = ((((lon + 180) % 360) + 360) % 360);
  const i = Math.min(g.w - 1, Math.floor(L / g.step)), j = Math.min(g.h - 1, Math.max(0, Math.floor((90 - lat) / g.step)));
  // Son identifiant.
  return g.ids[g.cells[j * g.w + i]] ?? null;
// Fin de gridAt.
}

/** Lissage de Chaikin d'une polyligne de points de la sphère (extrémités gardées si ouverte), ramenée sur la sphère. */
// chaikin : les points, fermée ou non, le nombre de passes (début).
function chaikin(pts, closed, passes = 3) {
  let cur = pts;
  for (let p = 0; p < passes; p++) {
    const out = closed ? [] : [cur[0]], n = cur.length, last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const a = cur[i], b = cur[(i + 1) % n];
      out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1], 0.75 * a[2] + 0.25 * b[2]]);
      out.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1], 0.25 * a[2] + 0.75 * b[2]]);
    }
    if (!closed) out.push(cur[n - 1]);
    cur = out.map(norm);
  }
  // Fermée : le premier point répété à la fin.
  return closed ? [...cur, cur[0]] : cur;
// Fin de chaikin.
}

/**
 * Bords d'une grille : polylignes plates [lon, lat, lon, lat, …] (format des frontières de la Terre). Les bords des
 * cases suivis de point triple en point triple, allégés (un sommet sur `keep`) puis lissés sur la sphère.
 */
// gridBorders : la grille (début).
function gridBorders(g, keep = 2) {
  const { w, h, step, cells } = g;
  // Sommet (vi, vj) → numéro (la longitude fait le tour).
  const vid = (vi, vj) => vj * w + (((vi % w) + w) % w);
  const vpos = (id) => { const vj = (id / w) | 0, vi = id - vj * w; return toVec(-180 + vi * step, 90 - vj * step); };
  // Arêtes entre cases d'identifiants différents.
  const edges = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = cells[j * w + i];
    if (cells[j * w + ((i + 1) % w)] !== c) edges.push([vid(i + 1, j), vid(i + 1, j + 1)]);
    if (j < h - 1 && cells[(j + 1) * w + i] !== c) edges.push([vid(i, j + 1), vid(i + 1, j + 1)]);
  }
  // Arêtes de chaque sommet.
  const at = new Map();
  edges.forEach(([a, b], k) => { for (const v of [a, b]) { const l = at.get(v); if (l) l.push(k); else at.set(v, [k]); } });
  const used = new Uint8Array(edges.length), out = [];
  // Suit les arêtes depuis un sommet tant qu'il n'y a qu'un seul chemin.
  const walk = (v, k, chain) => {
    while (true) {
      used[k] = 1; const [a, b] = edges[k]; v = a === v ? b : a; chain.push(v);
      const l = at.get(v); if (l.length !== 2) return; const nk = l[0] === k ? l[1] : l[0]; if (used[nk]) return; k = nk;
    }
  };
  for (let k = 0; k < edges.length; k++) {
    if (used[k]) continue;
    // Chaîne dans les deux sens depuis cette arête.
    const fwd = [edges[k][0]]; walk(edges[k][0], k, fwd);
    const back = [];
    const l0 = at.get(edges[k][0]);
    if (l0.length === 2) { const ok = l0[0] === k ? l0[1] : l0[0]; if (!used[ok]) { back.push(edges[k][0]); walk(edges[k][0], ok, back); back.shift(); } }
    const chain = [...back.reverse(), ...fwd];
    const closed = chain.length > 3 && chain[0] === chain[chain.length - 1];
    // Allégée : un sommet sur `keep`, extrémités gardées.
    const ids = closed ? chain.slice(0, -1) : chain;
    const lite = ids.filter((_, i) => i % keep === 0 || (!closed && i === ids.length - 1));
    if (lite.length < 2) continue;
    // Lissée sur la sphère, puis aplatie en [lon, lat, …].
    const smooth = chaikin(lite.map(vpos), closed && lite.length > 2);
    const flat = []; for (const p of smooth) flat.push(...toLonLat(p));
    if (flat.length >= 4) out.push(flat);
  }
  // Renvoie les polylignes.
  return out;
// Fin de gridBorders.
}

// Garde un calcul (fait une seule fois, à la première demande).
const memo = (fn) => { let v = null; return () => (v ??= fn()); };
/** Grille des pays : déplacement d'au plus 14°, morceaux de moins de 0,4 % de la Lune rendus au voisin. */
const COUNTRY_GRID = memo(() => {
  const sites = landingSites();
  return buildGrid(makeClassifier(sites.map((s) => ({ id: s.country, v: s.v })), 14, 0.6, 7), 0.004, sites.map((s) => [s.lon, s.lat]));
});
/** Grille des continents : déplacement d'au plus 18°, morceaux de moins de 1,5 % de la Lune rendus au voisin. */
const CONTINENT_GRID = memo(() => buildGrid(makeClassifier(continentSeeds(), 18, 0.6, 31), 0.015, MOON_CONTINENTS.flatMap((c) => c.seeds)));

/** Pays lunaire d'un point (longitude, latitude), d'après le découpage. */
// Déclare et exporte countryAt : longitude et latitude.
export const countryAt = (lon, lat) => gridAt(COUNTRY_GRID(), lon, lat);
/** Continent lunaire d'un point (longitude, latitude), d'après le découpage. */
// Déclare et exporte continentAt : longitude et latitude.
export const continentAt = (lon, lat) => gridAt(CONTINENT_GRID(), lon, lat);

/** Frontières entre pays lunaires : polylignes plates [lon, lat, …], lissées (calculées une fois). */
const BORDERS = memo(() => gridBorders(COUNTRY_GRID()));
// Déclare et exporte moonBorders.
export const moonBorders = () => BORDERS();
/** Frontières entre continents lunaires : polylignes plates [lon, lat, …], lissées (calculées une fois). */
const CONTINENT_BORDERS = memo(() => gridBorders(CONTINENT_GRID()));
// Déclare et exporte moonContinentBorders.
export const moonContinentBorders = () => CONTINENT_BORDERS();

/** Noms des pays lunaires, posés sur leur capitale (sinon au milieu de leurs sites) : [{ id, text, lon, lat }]. */
// Déclare et exporte countryLabels : les sites (début).
export function countryLabels(sites = landingSites()) {
  // Pour chaque pays qui a au moins un site (début).
  return MOON_COUNTRIES.map((c) => {
    // Ses sites.
    const own = sites.filter((s) => s.country === c.id);
    // Aucun : pas de nom.
    if (!own.length) return null;
    // Sa capitale (un de ses sites), sinon le milieu de ses sites sur la sphère.
    const cap = own.find((s) => s.name === c.capital.site);
    const [lon, lat] = cap ? [cap.lon, cap.lat] : toLonLat(norm(own.reduce((a, s) => [a[0] + s.v[0], a[1] + s.v[1], a[2] + s.v[2]], [0, 0, 0])));
    // Le nom.
    return { id: c.id, text: c.name, lon, lat };
  // Fin des pays.
  }).filter(Boolean);
// Fin de countryLabels.
}

/** Noms des continents lunaires, posés sur leur emplacement : [{ id, text, lon, lat }]. */
// Déclare et exporte continentLabels.
export const continentLabels = () => MOON_CONTINENTS.map((c) => ({ id: c.id, text: c.name, lon: c.label[0], lat: c.label[1] }));
