// Tests des profils de tuiles par astre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYER_GRADE, TILE_PROFILES, autoRotateByProximity, layerFadeAlpha, layerGrade, profileCacheOptions, profileScreenError, roadDisplayScale, terrainLevelDistance, tileProfile } from './astre-solide.tiles.js';

test('profils : finesse et mémoire par astre et par appareil', () => {
  // Terre : qualité relevée (ordinateur 1,5, téléphone 2,5/3,5/5, mémoire 600 et 220/130/70).
  assert.equal(profileScreenError({ bodyId: 'earth' }), 1.5);
  assert.equal(profileScreenError({ bodyId: 'earth', touch: true, tier: 'low', moving: true }), 5);
  assert.equal(profileCacheOptions({ bodyId: 'earth' }).tileCacheSize, 600);
  // Astres solides (Lune, Mars, Mercure, Vénus) : plus fins que la Terre.
  for (const id of ['moon', 'mars', 'mercury', 'venus']) assert.ok(profileScreenError({ bodyId: id }) < profileScreenError({ bodyId: 'earth' }));
  // Astre inconnu (satellite à carte) : profil générique des astres solides ; gamme inconnue : haut de gamme.
  assert.equal(tileProfile('pluton'), TILE_PROFILES.solid);
  assert.equal(profileScreenError({ bodyId: 'moon', touch: true, tier: '?' }), TILE_PROFILES.moon.sse.high);
  // Fond des océans en relief : la Terre seule.
  assert.deepEqual(Object.entries(TILE_PROFILES).filter(([, p]) => p.oceanFloor).map(([id]) => id), ['earth']);
  // Chaque profil a toutes ses clés.
  for (const p of Object.values(TILE_PROFILES)) for (const k of ['desktop', 'high', 'mid', 'low']) { assert.ok(p.sse[k] > 0); assert.ok(p.cache[k] > 0); }
});

// Test : échelle des tracés et des noms des rues selon l'agrandissement des tuiles à l'écran.
test('échelle d’affichage des rues : plus fine quand la tuile est agrandie, bornée et arrondie', () => {
  // iPhone (densité 3, rendu à 1,5) au repos, sse 3 : un texel ≈ 1,5 pixel CSS → tracés ×0,65.
  assert.equal(roadDisplayScale({ sse: 3, deviceRatio: 3, resolutionScale: 0.5 }), 0.65);
  // Ordinateur Retina (densité 2, rendu plein), sse 2 : pas d'agrandissement → 1.
  assert.equal(roadDisplayScale({ sse: 2, deviceRatio: 2, resolutionScale: 1 }), 1);
  // Téléphone d'entrée de gamme très agrandi : borné à 0,35.
  assert.equal(roadDisplayScale({ sse: 6, deviceRatio: 2, resolutionScale: 0.5 }), 0.35);
  // Valeurs illisibles : défauts.
  assert.ok(roadDisplayScale({ deviceRatio: Number.NaN }) > 0);
});

test('même niveau de tuiles au repos et en mouvement, sur tous les astres et tous les appareils', () => {
  for (const bodyId of Object.keys(TILE_PROFILES)) for (const touch of [false, true]) for (const tier of ['high', 'mid', 'low']) {
    assert.equal(profileScreenError({ bodyId, touch, tier, moving: true }), profileScreenError({ bodyId, touch, tier, moving: false }));
  }
});

test('couche à niveau minimal : arrive en fondu à partir de l’altitude où ses tuiles apparaissent', () => {
  // Téléphone (850 px de haut, finesse 2,5) : les tuiles de niveau 10 apparaissent vers 44 km d'altitude.
  const phone = terrainLevelDistance(10, { viewportH: 850, sse: 2.5 });
  assert.ok(phone > 43_000 && phone < 46_000, String(phone));
  // Ordinateur (1 000 px, finesse 1,5) : plus haut ; un niveau plus fin : deux fois plus bas.
  assert.ok(terrainLevelDistance(10, { viewportH: 1000, sse: 1.5 }) > phone);
  assert.ok(Math.abs(terrainLevelDistance(11, { viewportH: 850, sse: 2.5 }) - phone / 2) < 1);
  // Fondu : invisible au seuil et au-dessus, pleine à 60 % du seuil et en dessous, à moitié entre les deux.
  assert.equal(layerFadeAlpha(phone, phone), 0);
  assert.equal(layerFadeAlpha(phone * 3, phone), 0);
  assert.equal(layerFadeAlpha(phone * 0.6, phone), 1);
  assert.equal(layerFadeAlpha(500, phone), 1);
  assert.ok(Math.abs(layerFadeAlpha(phone * 0.8, phone) - 0.5) < 1e-9);
  // Toujours croissante en descendant ; valeurs illisibles : couche pleine.
  let last = 0;
  for (let k = 1; k >= 0.5; k -= 0.05) { const a = layerFadeAlpha(phone * k, phone); assert.ok(a >= last); last = a; }
  assert.equal(layerFadeAlpha(NaN, phone), 1);
  assert.equal(layerFadeAlpha(1000, 0), 1);
});

test('couleurs de la couche IGN : accordées à Sentinel-2 pendant le fondu, rendues peu à peu de près', () => {
  const start = 44_000;
  // Pendant tout le fondu (du seuil à 60 % du seuil) : assombrie et désaturée.
  for (const k of [3, 1, 0.8, 0.6]) assert.deepEqual(layerGrade(start * k, start), LAYER_GRADE.far);
  // Tout près (15 % du seuil et moins) : presque ses couleurs d'origine.
  for (const k of [0.15, 0.05, 0]) assert.deepEqual(layerGrade(start * k, start), LAYER_GRADE.near);
  // Entre les deux : toujours plus claire et plus colorée en s'approchant, sans saut.
  let last = layerGrade(start * 0.6, start);
  for (let k = 0.58; k >= 0.15; k -= 0.02) {
    const g = layerGrade(start * k, start);
    assert.ok(g.brightness >= last.brightness && g.saturation >= last.saturation);
    assert.ok(g.brightness - last.brightness < 0.03 && g.saturation - last.saturation < 0.04);
    last = g;
  }
  // Valeurs illisibles : réglage de près.
  assert.deepEqual(layerGrade(NaN, start), LAYER_GRADE.near);
});

test('rotation automatique : coupée de près, reprise au recul, sauf choix de l’utilisateur', () => {
  // Elle tournait : coupée en s'approchant, reprise en reculant.
  let s = autoRotateByProximity({ on: true, suspended: false }, 'near');
  assert.deepEqual(s, { on: false, suspended: true });
  // L'interface confirme « coupée » : la reprise est gardée.
  s = autoRotateByProximity(s, { user: false });
  assert.deepEqual(s, { on: false, suspended: true });
  assert.deepEqual(autoRotateByProximity(s, 'far'), { on: true, suspended: false });
  // Elle était déjà coupée par l'utilisateur : rien à reprendre au recul.
  s = autoRotateByProximity({ on: false, suspended: false }, 'near');
  assert.deepEqual(autoRotateByProximity(s, 'far'), { on: false, suspended: false });
  // Rallumée de près par l'utilisateur : son choix tient, de près comme au recul.
  s = autoRotateByProximity({ on: false, suspended: true }, { user: true });
  assert.deepEqual(s, { on: true, suspended: false });
  assert.deepEqual(autoRotateByProximity(s, 'far'), { on: true, suspended: false });
  // S'approcher deux fois de suite ne perd pas la reprise.
  s = autoRotateByProximity(autoRotateByProximity({ on: true, suspended: false }, 'near'), 'near');
  assert.deepEqual(autoRotateByProximity(s, 'far'), { on: true, suspended: false });
  // Coupée par l'utilisateur loin de tout astre : simple arrêt.
  assert.deepEqual(autoRotateByProximity({ on: true, suspended: false }, { user: false }), { on: false, suspended: false });
});
