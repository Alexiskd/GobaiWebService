// Importe test, le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict, pour les vérifications.
import assert from 'node:assert/strict';
// Ce qui est testé.
import { CONTINENTS, CONTINENT_REF_ZOOM, LABEL_MIN_ZOOM, LEVELS, LabelTileSource, boxInRing, cityLevel, labelEntries, nativeLine, placeContinent, planGlobal, planLabelTile, ringPx, spaced, worldPx } from './labelTiles.jsx';
import { LandMask, continentLands, continentOf } from './landMask.jsx';
import { localCountryName } from '../../LabelEngine/countryNativeNames.jsx';

// Mesure : 6 pixels par caractère à la taille 10.
const measure = (t, font) => t.length * 0.6 * font;
// Pays et villes d'essai.
// Contours simplifiés (rectangles) : la France large, la Belgique petite.
const countries = [
  { text: 'France', lon: 2.55, lat: 46.7, rank: 2, ring: [-4.5, 43, 7.5, 43, 7.5, 50.5, -4.5, 50.5, -4.5, 43] },
  { text: 'Belgique', lon: 4.6, lat: 50.6, rank: 3, ring: [2.6, 49.6, 6.3, 49.6, 6.3, 51.4, 2.6, 51.4, 2.6, 49.6] },
];
// Terres d'essai : un grand rectangle autour du centre de chaque continent (comme les pays de GET /borders).
const rect = (lon0, lat0, lon1, lat1) => [lon0, lat0, lon1, lat0, lon1, lat1, lon0, lat1, lon0, lat0];
const landCountries = CONTINENTS.map((c) => ({ name: c.id, parts: [{ lon: c.lon, lat: c.lat, ring: rect(c.lon - 30, Math.max(-85, c.lat - 12), c.lon + 30, Math.min(84, c.lat + 12)) }] }));
const land = continentLands(landCountries);
const cities = [
  { name: 'Paris', lon: 2.35, lat: 48.86, pop: 11e6, capital: true },
  { name: 'Lyon', lon: 4.83, lat: 45.76, pop: 2.3e6 },
  { name: 'Rouen', lon: 1.1, lat: 49.44, pop: 4.6e5 },
  { name: 'Évreux', lon: 1.15, lat: 49.02, pop: 5e4 },
];

test('noms à plat : niveaux distincts, du continent au lieu-dit, deux niveaux entre chaque catégorie', () => {
  // Ordre des catégories et niveaux d'apparition : continents 1, pays 3, capitales et grandes agglomérations 5
  // (même niveau, même taille), villes 7, petites villes 9, villages 11, hameaux 13, lieux-dits 15.
  const order = ['continent', 'country', 'capital', 'metro', 'city', 'town', 'village', 'hamlet', 'locality'];
  assert.deepEqual(order.map((k) => LEVELS[k].minZoom), [1, 3, 5, 5, 7, 9, 11, 13, 15]);
  assert.deepEqual(order.map((k) => LEVELS[k].order), [0, 1, 2, 2, 3, 4, 5, 6, 7]);
  assert.equal(LEVELS.metro.size, LEVELS.capital.size);
  // Continents seuls aux niveaux 1-2 ; pays jusqu'au niveau 8.
  assert.equal(LEVELS.continent.maxZoom, 2); assert.equal(LEVELS.country.maxZoom, 8);
  // Catégories des villes de l'app.
  assert.deepEqual(cities.map(cityLevel), ['capital', 'metro', 'city', 'town']);
  const e = labelEntries({ countries, cities });
  // Priorités : toute catégorie avant la suivante.
  const prio = (k) => e.filter((x) => x.level === k).map((x) => x.prio);
  assert.ok(Math.max(...prio('continent')) < Math.min(...prio('country')) && Math.max(...prio('country')) < Math.min(...prio('capital')));
  // Pays sans contour : pas de nom (il pourrait déborder).
  assert.equal(labelEntries({ countries: [{ text: 'Sans contour', lon: 0, lat: 0 }] }).filter((x) => x.level === 'country').length, 0);
});

test('noms à plat : nom traduit, et nom local en petit au-dessus (langue et écriture de la région)', () => {
  // Continents : nom français, et au-dessus mandarin, arabe, anglais, espagnol, russe.
  assert.deepEqual(CONTINENTS.map((c) => c.native), ['亚洲', 'أفريقيا', 'North America', 'América del Sur', 'Европа', 'Oceania', 'Antarctica']);
  assert.equal(CONTINENTS[4].text, 'Europe');
  // Nom local seulement s'il diffère (France / France : rien ; Allemagne / Deutschland : écrit).
  assert.equal(nativeLine('France', 'France'), null); assert.equal(nativeLine('Allemagne', 'Deutschland'), 'Deutschland');
  const e = labelEntries({ countries: [{ text: 'Allemagne', native: 'Deutschland', lon: 10, lat: 51, ring: [5, 47, 15, 47, 15, 55, 5, 55, 5, 47] }], cities: [{ name: 'München', nameFr: 'Munich', lon: 11.6, lat: 48.1, pop: 1.5e6 }] });
  assert.ok(e.some((x) => x.level === 'country' && x.text === spaced('Allemagne') && x.native === 'Deutschland'));
  assert.ok(e.some((x) => x.level === 'metro' && x.text === 'Munich' && x.native === 'München'));
  // Écritures sans capitales (chinois, arabe) : telles quelles ; latin et cyrillique : capitales espacées.
  assert.equal(spaced('亚洲'), '亚洲'); assert.equal(spaced('أفريقيا'), 'أفريقيا');
  assert.equal(spaced('Европа'), 'Е\u2009В\u2009Р\u2009О\u2009П\u2009А');
  // Pays : nom local (Allemagne → Deutschland, Chine → 中国), nom français à défaut.
  assert.equal(localCountryName('Allemagne'), 'Deutschland'); assert.equal(localCountryName('Espagne'), 'España');
  assert.equal(localCountryName('Chine'), '中国'); assert.equal(localCountryName('Inconnu'), 'Inconnu');
});

test('noms à plat : un pays ne dépasse jamais ses frontières (taille réduite, ou attend un zoom plus proche)', () => {
  const e = labelEntries({ countries });
  for (const z of [3, 4, 5, 6, 7]) {
    const [px, py] = worldPx(3, 48, z);
    const kept = planGlobal(e, z, [px - 1024, py - 1024, px + 1024, py + 1024], { measure }).filter((x) => x.level === 'country');
    // Chaque pays gardé tient entier dans son contour.
    for (const k of kept) assert.ok(boxInRing(k.box, ringPx(k.ring, k.lon, z)), `${k.text} au niveau ${z}`);
    // La France a la place dès le niveau 4 ; la Belgique, petite, plus tard.
    if (z >= 4) assert.ok(kept.some((k) => k.text === spaced('France')), `France au niveau ${z}`);
    if (z === 3) assert.ok(!kept.some((k) => k.text === spaced('Belgique')));
  }
});

test('noms à plat : aucun chevauchement, même choix pour toutes les tuiles (jamais coupés)', () => {
  const e = labelEntries({ countries, cities });
  // Niveau 2 : seuls les continents.
  const z2 = planGlobal(e, 2, [0, 0, 1024, 1024], { measure, land });
  assert.ok(z2.length && z2.every((x) => x.level === 'continent'));
  // Niveau 8 autour de Paris : aucune boîte ne chevauche une autre.
  const [px, py] = worldPx(2.35, 48.86, 8);
  const z8 = planGlobal(e, 8, [px - 512, py - 512, px + 512, py + 512], { measure });
  for (let i = 0; i < z8.length; i++) for (let j = i + 1; j < z8.length; j++) {
    const a = z8[i].box, b = z8[j].box;
    assert.ok(!(a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]), `${z8[i].text} / ${z8[j].text}`);
  }
  // Deux tuiles voisines qui touchent Paris : même décision pour Paris (écrit dans les deux, à la même place au monde).
  const tx = Math.floor(px / 256), ty = Math.floor(py / 256);
  const a = planLabelTile(e, [], { z: 8, x: tx, y: ty }, { measure }).find((l) => l.text === 'Paris');
  const b = planLabelTile(e, [], { z: 8, x: tx + 1, y: ty }, { measure }).find((l) => l.text === 'Paris');
  assert.ok(a);
  if (b) assert.ok(Math.abs((a.x + tx * 256) - (b.x + (tx + 1) * 256)) < 1e-6);
});

test('noms à plat : lieux des tuiles entiers dans leur tuile de données, sans doublon des villes', () => {
  const e = labelEntries({ countries: [], cities });
  // Tuile de niveau 12 qui contient Conflans.
  const [px, py] = worldPx(2.1, 48.99, 12), coord = { z: 12, x: Math.floor(px / 256), y: Math.floor(py / 256) };
  // Milieu de cette tuile (longitude, latitude) : la petite ville y est posée, son nom tient entier dans la tuile.
  const n = 2 ** 12, lon = ((coord.x + 0.5) / n) * 360 - 180, lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (coord.y + 0.5)) / n))) * 180) / Math.PI;
  const places = [
    { name: 'Conflans-Sainte-Honorine', lon, lat, tier: 3, order: 310, place: 'town', level: 'town' },
    // Même petite ville au bord de sa tuile : son nom serait coupé, il est refusé.
    { name: 'Au-bord-de-la-tuile', lon: 2.1, lat: 48.99, tier: 3, order: 320, place: 'town', level: 'town' },
    { name: 'Rouen', lon: 1.1, lat: 49.44, tier: 2, order: 200, place: 'city', level: 'city' },
    { name: 'Lieu-dit', lon: 2.1, lat: 48.995, tier: 3, order: 360, place: 'locality', level: 'locality' },
  ];
  const out = planLabelTile(e, places, coord, { measure }).map((l) => l.text);
  // La petite ville est écrite ; le lieu-dit (niveau 15) pas encore ; Rouen (déjà une ville de l'app) pas en double.
  assert.ok(out.includes('Conflans-Sainte-Honorine'));
  assert.ok(!out.includes('Au-bord-de-la-tuile'));
  assert.ok(!out.includes('Lieu-dit'));
  assert.equal(out.filter((t) => t === 'Rouen').length, 0);
});

test('source des noms à plat : version, tuile vide sans nom, texte écrit sinon', async () => {
  const calls = [];
  const makeCanvas = (size) => ({ width: size, height: size, getContext: () => new Proxy({ measureText: (t) => ({ width: t.length * 6 }) }, { get: (o, k) => (k in o ? o[k] : (...a) => calls.push([k, ...a])), set: (o, k, v) => { o[k] = v; return true; } }) });
  const src = new LabelTileSource({ makeCanvas });
  assert.equal(src.ready, false);
  const v0 = src.version;
  src.setLand(landCountries); src.setCountries(countries); src.setCities(cities);
  assert.ok(src.ready); assert.ok(src.version > v0);
  // Tuile du milieu du Pacifique au niveau 3 : rien à écrire, canevas vide de 4 pixels.
  assert.equal((await src.loadImage({ z: 3, x: 0, y: 3 })).width, 4);
  // Tuile de l'Europe au niveau 1 : le continent est écrit traduit, et en russe en petit au-dessus.
  const [ex, ey] = worldPx(16, 53, 1);
  const c = await src.loadImage({ z: 1, x: Math.floor(ex / 256), y: Math.floor(ey / 256) });
  assert.equal(c.width, 512);
  const europe = calls.find((k) => k[0] === 'fillText' && k[1] === spaced('Europe')), native = calls.find((k) => k[0] === 'fillText' && k[1] === 'Европа');
  assert.ok(europe && native); assert.ok(native[3] < europe[3]);
  // Tuile de la France au niveau 5 : le pays est écrit.
  const [px, py] = worldPx(2.55, 46.7, 5);
  await src.loadImage({ z: 5, x: Math.floor(px / 256), y: Math.floor(py / 256) });
  assert.ok(calls.some((k) => k[0] === 'fillText' && k[1] === spaced('France')));
  // Pays masqués : nouvelle version, plus de pays.
  const v1 = src.version; src.setVisible({ countries: false }); assert.ok(src.version > v1);
  assert.ok(src.entries.every((x) => x.level !== 'country'));
});

test('continents : chacun dans ses terres, centré, jamais au-delà des littoraux', () => {
  // Rangement des morceaux de pays par continent (point d'ancrage).
  assert.equal(continentOf(108, 62), 'asia'); assert.equal(continentOf(33.8, 39.4), 'asia'); assert.equal(continentOf(44.8, 23.6), 'asia');
  assert.equal(continentOf(32.4, 49.4), 'europe'); assert.equal(continentOf(-18.9, 64.7), 'europe'); assert.equal(continentOf(29.5, 26), 'africa');
  assert.equal(continentOf(38, 16), 'africa'); assert.equal(continentOf(-80.9, 8.4), 'north-america'); assert.equal(continentOf(-73.3, 3.4), 'south-america');
  assert.equal(continentOf(143, -5.5), 'oceania'); assert.equal(continentOf(114, -1), 'asia'); assert.equal(continentOf(30, -78), 'antarctica');
  // Masque : boîte sur terre ou non, centre de gravité au milieu d'un carré.
  const m = new LandMask([rect(-20, -20, 20, 20)]), [a0, b0] = worldPx(-20, 20, 2), [a1, b1] = worldPx(20, -20, 2);
  assert.ok(m.boxOnLand([a0 + 2, b0 + 2, a1 - 2, b1 - 2], 2)); assert.equal(m.boxOnLand([a0 - 3, b0 + 2, a1 - 2, b1 - 2], 2), false);
  const [cx, cy] = m.center(2), [mx, my] = worldPx(0, 0, 2);
  assert.ok(Math.abs(cx - mx) < 1 && Math.abs(cy - my) < 1);
  // Nom posé au centre, entièrement sur terre ; terres trop petites : aucun nom.
  const e = labelEntries({}).find((x) => x.id === 'africa');
  const p = placeContinent(e, 2, m, measure, 0.69);
  assert.ok(p && m.boxOnLand(p.box, 2)); assert.ok(Math.abs(p.px - mx) < 3 && Math.abs((p.box[1] + p.box[3]) / 2 - my) < 3);
  assert.equal(placeContinent(e, 1, new LandMask([rect(0, 0, 1, 1)]), measure, 0.69), null);
  // Sans terres reçues : pas de continent (il pourrait déborder).
  assert.ok(planGlobal(labelEntries({}), 2, [0, 0, 1024, 1024], { measure }).every((x) => x.level !== 'continent'));
});

test('continents : même endroit et même taille sur le globe aux niveaux 1 et 2 (aucun saut au changement de niveau)', () => {
  const e = labelEntries({}), cache = new Map();
  const z1 = planGlobal(e, 1, [0, 0, 512, 512], { measure, scale: 0.69, land, cache });
  const z2 = planGlobal(e, 2, [0, 0, 1024, 1024], { measure, scale: 0.69, land, cache });
  assert.equal(CONTINENT_REF_ZOOM, 1);
  assert.ok(z1.length >= 5);
  for (const a of z1) {
    const b = z2.find((x) => x.id === a.id);
    // Niveau 2 : la place du niveau 1, deux fois plus grande en pixels, donc identique sur le globe.
    assert.ok(b, a.id);
    assert.equal(b.px, a.px * 2); assert.equal(b.py, a.py * 2); assert.equal(b.font, a.font * 2);
    assert.deepEqual(b.box, a.box.map((v) => v * 2));
    assert.equal(b.text, a.text);
  }
  // Une seule place calculée par continent, quel que soit le nombre de niveaux demandés.
  assert.equal(cache.size, CONTINENTS.length);
});
