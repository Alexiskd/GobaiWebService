// Tests de l'engine pollution-lumineuse (node --test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayLight, mosaicUv, nightAmount, NIGHT_FLOOR, shadowAlpha } from './pollution-lumineuse.math.js';
import { LightPollutionLayer, POLLUTION_LAYER, POLLUTION_RENDER_ORDER, POLLUTION_SHELL_RADIUS, SHADOW_RENDER_ORDER } from './pollution-lumineuse.layer.js';
import * as THREE from 'three';

test('mosaïque : longitude 0 et équateur au centre, nord en haut, bornée au Web Mercator', () => {
  // Longitude 0, latitude 0 : centre.
  const c = mosaicUv([1, 0, 0]);
  assert.ok(Math.abs(c.u - 0.5) < 1e-12 && Math.abs(c.v - 0.5) < 1e-12);
  // Longitude 90° est (−z dans le repère des tuiles) : u = 0,75.
  assert.ok(Math.abs(mosaicUv([0, 0, -1]).u - 0.75) < 1e-12);
  // Pôle Nord : haut de l'image (v = 0), sans infini.
  assert.ok(Math.abs(mosaicUv([0, 1, 0]).v) < 1e-9);
  // Paris (48,85° N) : dans la moitié nord.
  const lat = (48.85 * Math.PI) / 180;
  assert.ok(mosaicUv([Math.cos(lat), Math.sin(lat), 0]).v < 0.5);
});

test('nuit : jour sans lumière, nuit noire pleine, crépuscule entre les deux, vue de nuit partout', () => {
  assert.equal(nightAmount(0.5), 0);
  assert.equal(nightAmount(-0.5), 1);
  const t = nightAmount(-0.035);
  assert.ok(t > 0.3 && t < 0.7);
  assert.equal(nightAmount(0.9, 1), 1);
});

test('matériaux TSL : couleur des lumières, couleur et opacité de l\'ombre', () => {
  // Repère et variables des tuiles (faux).
  const layer = new LightPollutionLayer({ root: new THREE.Object3D(), uniforms: { lgMap: { value: new THREE.Texture() }, lgOn: { value: 1 }, lightsOn: { value: 1 }, lightView: { value: 0 }, ltLinear: { value: 0 } } });
  // Matériaux à nœuds, avec leurs nœuds de couleur (et d'opacité pour l'ombre).
  assert.equal(layer.mesh.material.isNodeMaterial, true); assert.ok(layer.mesh.material.colorNode);
  assert.ok(layer.shadowMesh.material.colorNode && layer.shadowMesh.material.opacityNode);
  // Lumière ajoutée : source + destination.
  assert.equal(layer.mesh.material.blendDst, THREE.OneFactor);
  // Libération.
  layer.dispose();
});

test('couche : coque sous les nuages, sur son propre calque, dessinée avant l\'atmosphère, variables partagées', () => {
  // Repère des tuiles et variables des tuiles (faux).
  const root = new THREE.Object3D();
  const uniforms = { lgMap: { value: null }, lgOn: { value: 1 }, lightsOn: { value: 1 }, lightView: { value: 0 }, ltLinear: { value: 0 } };
  const layer = new LightPollutionLayer({ root, uniforms });
  // Rattachée au repère, au-dessus du sol de 3 km.
  assert.equal(layer.mesh.parent, root);
  assert.ok(POLLUTION_SHELL_RADIUS > 1 && POLLUTION_SHELL_RADIUS < 1.001);
  // Seulement sur son calque (pas le calque 0 de la scène).
  const scene = new THREE.Layers();
  assert.equal(layer.mesh.layers.test(scene), false);
  const own = new THREE.Layers(); own.set(POLLUTION_LAYER);
  assert.equal(layer.mesh.layers.test(own), true);
  // Avant l'atmosphère et les nuages.
  assert.ok(layer.mesh.renderOrder < 0 && layer.mesh.renderOrder === POLLUTION_RENDER_ORDER);
  // Mêmes objets que les tuiles : l'interrupteur des lumières suit.
  assert.equal(layer.uniforms.lightsOn, uniforms.lightsOn);
  // Soleil et ombre.
  layer.update([0, 1, 0], 0.4);
  assert.deepEqual(layer.uniforms.sunDir.value.toArray(), [0, 1, 0]);
  assert.equal(layer.uniforms.shade.value, 0.4);
  assert.equal(layer.uniforms.intensity.value, 1);
  layer.update([0, 1, 0], 0.4, 0.25);
  assert.equal(layer.uniforms.intensity.value, 0.25);
  // Ombre : même calque, dessinée avant les lumières, mêmes variables, visible avec elles ou seule.
  assert.equal(layer.shadowMesh.parent, root);
  assert.ok(layer.shadowMesh.layers.test(own) && SHADOW_RENDER_ORDER < POLLUTION_RENDER_ORDER);
  assert.equal(layer.shadowMesh.material.userData.uniforms, layer.uniforms);
  layer.setVisible(false, true);
  assert.equal(layer.mesh.visible, false); assert.equal(layer.shadowMesh.visible, true);
  // Libération.
  layer.dispose();
  assert.equal(root.children.length, 0);
});

test('ombre : plein jour sans ombre, nuit noire au plancher, terminateur en dégradé large', () => {
  assert.equal(dayLight(1), 1);
  assert.equal(dayLight(-0.5), 0);
  assert.ok(shadowAlpha(1) < 1e-12);
  assert.ok(Math.abs(shadowAlpha(-0.5) - (1 - NIGHT_FLOOR)) < 1e-12);
  // La lumière baisse sans saut du plein jour à la nuit.
  let prev = 1;
  for (let c = 1; c >= -0.4; c -= 0.01) { const l = dayLight(c); assert.ok(l <= prev + 1e-12); assert.ok(prev - l < 0.03); prev = l; }
  // Dégradé large : à l'horizon il reste de la lumière, à 10° sous l'horizon pas encore la nuit noire.
  assert.ok(dayLight(0) > 0.1 && dayLight(0) < 0.4);
  assert.ok(dayLight(-0.17) > 0.01);
  // Vue de nuit : ombre partout.
  assert.ok(Math.abs(shadowAlpha(1, 1) - (1 - NIGHT_FLOOR)) < 1e-12);
});

