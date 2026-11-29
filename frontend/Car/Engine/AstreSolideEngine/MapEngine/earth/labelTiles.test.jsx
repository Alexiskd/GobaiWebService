// Importe test, le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict, pour les vérifications.
import assert from 'node:assert/strict';
// Ce qui est testé.
import { LABEL_MIN_ZOOM, LabelTileSource, cityTier, labelEntries, planGlobal, planLabelTile, spaced, worldPx } from './labelTiles.jsx';

// Mesure : 6 pixels par caractère à la taille 10.
const measure = (t, font) => t.length * 0.6 * font;
// Pays et villes d'essai.
const countries = [{ text: 'France', lon: 2.55, lat: 46.7, rank: 2 }, { text: 'Belgique', lon: 4.6, lat: 50.6, rank: 3 }];
const cities = [
  { name: 'Paris', lon: 2.35, lat: 48.86, pop: 11e6, capital: true },
  { name: 'Lyon', lon: 4.83, lat: 45.76, pop: 2.3e6 },
  { name: 'Rouen', lon: 1.1, lat: 49.44, pop: 4.6e5 },
  { name: 'Évreux', lon: 1.15, lat: 49.02, pop: 5e4 },
];

test('noms à plat : pays d’abord, villes selon leur taille et le zoom', () => {
  const e = labelEntries({ countries, cities });
  // Pays en capitales espacées, visibles dès le niveau 1 (rang 2) ou 2 (rang 3).
  assert.equal(e[0].text, spaced('France')); assert.equal(e[0].minZoom, LABEL_MIN_ZOOM); assert.equal(e[1].minZoom, 2);
  // Niveaux des villes : métropole, grande ville, ville, petite ville ; apparition de plus en plus près.
  assert.deepEqual(cities.map(cityTier), [0, 1, 2, 3]);
  assert.deepEqual(e.filter((x) => x.kind === 'city').map((x) => x.minZoom), [3, 4, 6, 8]);
  // Priorités : tout pays avant toute ville.
  assert.ok(Math.max(...e.filter((x) => x.kind === 'country').map((x) => x.prio)) < Math.min(...e.filter((x) => x.kind === 'city').map((x) => x.prio)));
});

test('noms à plat : aucun chevauchement, même choix pour toutes les tuiles (jamais coupés)', () => {
  const e = labelEntries({ countries, cities });
  // Niveau 2 : seuls les pays ; France gagne contre Belgique si elles se chevauchent.
  const z2 = planGlobal(e, 2, [0, 0, 1024, 1024], { measure });
  assert.ok(z2.every((x) => x.kind === 'country'));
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
    { name: 'Conflans-Sainte-Honorine', lon, lat, tier: 3, order: 310, place: 'town' },
    // Même petite ville au bord de sa tuile : son nom serait coupé, il est refusé.
    { name: 'Au-bord-de-la-tuile', lon: 2.1, lat: 48.99, tier: 3, order: 320, place: 'town' },
    { name: 'Rouen', lon: 1.1, lat: 49.44, tier: 2, order: 200, place: 'city' },
    { name: 'Lieu-dit', lon: 2.1, lat: 48.995, tier: 3, order: 360, place: 'locality' },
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
  src.setCountries(countries); src.setCities(cities);
  assert.ok(src.ready); assert.ok(src.version > v0);
  // Tuile du milieu du Pacifique au niveau 3 : rien à écrire, canevas vide de 4 pixels.
  assert.equal((await src.loadImage({ z: 3, x: 0, y: 3 })).width, 4);
  // Tuile de la France au niveau 2 : le nom du pays est écrit.
  const [px, py] = worldPx(2.55, 46.7, 2);
  const c = await src.loadImage({ z: 2, x: Math.floor(px / 256), y: Math.floor(py / 256) });
  assert.equal(c.width, 512);
  assert.ok(calls.some((k) => k[0] === 'fillText' && k[1] === spaced('France')));
  // Pays masqués : nouvelle version, plus de pays.
  const v1 = src.version; src.setVisible({ countries: false }); assert.ok(src.version > v1);
  assert.ok(src.entries.every((x) => x.kind !== 'country'));
});
