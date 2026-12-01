// Tests des noms de continents de la Lune écrits à plat (node --test via tsx).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTINENT_REF_ZOOM, atZoom, planGlobal, worldPx } from '../MapEngine/earth/labelTiles.jsx';
import { RegionMask } from '../MapEngine/earth/landMask.jsx';
import { MOON_CONTINENTS, continentAt } from './moonCountries.jsx';
import { MOON_CONTINENT_MAX_ZOOM, createMoonContinentTiles, moonContinentMasks, moonContinentNames } from './moonContinentTiles.jsx';

// Mesure : 0,6 fois la taille de police par caractère.
const measure = (t, font) => t.length * 0.6 * font;
// Longitude et latitude d'un point en pixels du niveau z (inverse du Web Mercator).
const lonLat = (x, y, z) => { const W = 256 * 2 ** z; return [(x / W) * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / W))) * (180 / Math.PI)]; };

test('masque par fonction : emprise, centre et boîte entièrement dedans', () => {
  // Région : un carré de 40° autour de l'origine.
  const m = new RegionMask((lon, lat) => Math.abs(lon) < 20 && Math.abs(lat) < 20);
  assert.ok(m.ready);
  const [a0, b0] = worldPx(-20, 20, 1), [a1, b1] = worldPx(20, -20, 1), [mx, my] = worldPx(0, 0, 1);
  assert.ok(m.boxOnLand([a0 + 2, b0 + 2, a1 - 2, b1 - 2], 1));
  assert.equal(m.boxOnLand([a0 - 3, b0 + 2, a1 - 2, b1 - 2], 1), false);
  const [cx, cy] = m.center(1);
  assert.ok(Math.abs(cx - mx) < 1.5 && Math.abs(cy - my) < 1.5);
  // Région vide, ou sans fonction : rien ne tient.
  assert.equal(new RegionMask(() => false).boxOnLand([10, 10, 12, 12], 1), false);
  assert.equal(new RegionMask(null).ready, false);
});

test('Lune : chaque continent a son nom, entièrement dans ses limites', () => {
  const names = moonContinentNames(), masks = moonContinentMasks();
  assert.equal(names.length, MOON_CONTINENTS.length);
  const src = createMoonContinentTiles({ makeCanvas: () => ({ getContext: () => ({ measureText: (t) => ({ width: t.length * 6 }) }) }) });
  assert.ok(src.ready);
  // Un niveau de plus que les noms : ses tuiles vides effacent les noms quand on s'approche.
  assert.equal(src.maxZoom, MOON_CONTINENT_MAX_ZOOM + 1);
  const W = 256 * 2 ** CONTINENT_REF_ZOOM;
  const kept = planGlobal(src.entries, CONTINENT_REF_ZOOM, [0, 0, W, W], { measure, scale: 0.69, land: masks, cache: new Map() });
  // Tous les continents sont écrits.
  assert.deepEqual(kept.map((k) => k.id).sort(), MOON_CONTINENTS.map((c) => c.id).sort());
  for (const k of kept) {
    // Les quatre coins et le centre de la boîte du nom sont dans le continent : le nom ne dépasse pas de son bord.
    const [x0, y0, x1, y1] = k.box;
    for (const [x, y] of [[x0 + 0.5, y0 + 0.5], [x1 - 0.5, y0 + 0.5], [x0 + 0.5, y1 - 0.5], [x1 - 0.5, y1 - 0.5], [(x0 + x1) / 2, (y0 + y1) / 2]]) {
      assert.equal(continentAt(...lonLat(x, y, CONTINENT_REF_ZOOM)), k.id, `${k.id} dépasse`);
    }
    assert.ok(masks[k.id].boxOnLand(k.box, CONTINENT_REF_ZOOM));
  }
});

test('même endroit et même taille sur le globe à tous les niveaux (aucun saut au changement de niveau)', () => {
  const src = createMoonContinentTiles({ makeCanvas: () => ({ getContext: () => ({ measureText: (t) => ({ width: t.length * 6 }) }) }) });
  const masks = moonContinentMasks(), cache = new Map();
  const at = (z) => { const W = 256 * 2 ** z; return planGlobal(src.entries, z, [0, 0, W, W], { measure, scale: 0.69, land: masks, cache }); };
  const ref = at(CONTINENT_REF_ZOOM);
  for (let z = CONTINENT_REF_ZOOM + 1; z <= MOON_CONTINENT_MAX_ZOOM; z++) {
    const k = 2 ** (z - CONTINENT_REF_ZOOM), list = at(z);
    for (const r of ref) {
      const same = list.find((x) => x.id === r.id);
      assert.ok(same, `${r.id} absent au niveau ${z}`);
      // Position et taille multipliées par l'agrandissement du niveau : identiques sur le globe.
      assert.ok(Math.abs(same.px - r.px * k) < 1e-9 && Math.abs(same.py - r.py * k) < 1e-9 && Math.abs(same.font - r.font * k) < 1e-9);
      // Même point de la Lune.
      const [lonA, latA] = lonLat(r.px, r.py, CONTINENT_REF_ZOOM), [lonB, latB] = lonLat(same.px, same.py, z);
      assert.ok(Math.abs(lonA - lonB) < 1e-9 && Math.abs(latA - latB) < 1e-9);
    }
  }
  // Au-delà du dernier niveau des continents : plus de nom de continent.
  const beyond = MOON_CONTINENT_MAX_ZOOM + 1, Wb = 256 * 2 ** beyond;
  assert.equal(planGlobal(src.entries, beyond, [0, 0, Wb, Wb], { measure, scale: 0.69, land: masks, cache }).length, 0);
  // Niveau de référence : la place n'est pas transformée.
  assert.equal(atZoom(ref[0], CONTINENT_REF_ZOOM), ref[0]);
});
