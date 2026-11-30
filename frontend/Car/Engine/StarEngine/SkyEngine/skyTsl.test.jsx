// Tests du lot 3 de la migration WebGPU : ciel, Soleil, Lune et mosaïques ShadowCam en TSL. Les matériaux sont
// construits (nœuds TSL) sans carte graphique ; leur rendu se vérifie à l'œil au dernier lot.

// Importe le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict.
import assert from 'node:assert/strict';
// Importe three.js.
import * as THREE from 'three';
// Importe le ciel.
import { SkyLayer } from './skyLayer.jsx';
// Importe la surface du Soleil.
import { createSunSurface } from '../../EruptionEngine/sunSurface.jsx';
// Importe le matériau de la surface de la Lune.
import { createMoonSurfaceMaterial } from '../../AstreSolideEngine/MoonEngine/moonModel.jsx';

// Ciel : Voie lactée en TSL, étoiles en sprites instanciés.
test('ciel : Voie lactée et étoiles en TSL', () => {
  // Téléchargement du catalogue neutralisé (rien à charger dans les tests).
  const fetch0 = globalThis.fetch; globalThis.fetch = () => new Promise(() => {});
  // Le ciel.
  const sky = new SkyLayer();
  // Voie lactée : matériau à nœuds.
  assert.equal(sky.milkyWay.material.isNodeMaterial, true); assert.ok(sky.milkyWay.material.fragmentNode);
  // Trois étoiles.
  sky.setStars({ positions: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), mags: new Float32Array([0, 2, 5]), colors: new Float32Array(9).fill(1) });
  // Sprite instancié, une instance par étoile, taille réglée.
  assert.equal(sky.stars.isSprite, true); assert.equal(sky.stars.count, 3); assert.ok(sky.starMaterial.sizeNode);
  // Libération ; fetch rendu.
  sky.dispose(); globalThis.fetch = fetch0;
// Fin du test.
});

// Soleil : surface en TSL, éruptions en sprites instanciés, régions réelles posables.
test('Soleil : surface et éruptions en TSL', () => {
  // Le Soleil.
  const sun = createSunSurface(1);
  // Surface : matériau à nœuds.
  assert.equal(sun.material.isNodeMaterial, true); assert.ok(sun.material.fragmentNode);
  // Éruptions : sprite instancié, un grain par instance.
  const er = sun.userData.eruptions;
  // Vérifications.
  assert.equal(er.isSprite, true); assert.ok(er.count > 0); assert.ok(er.material.positionNode && er.material.sizeNode);
  // Deux régions réelles : 2 × 320 grains.
  sun.userData.setEruptionSites([{ dir: [1, 0, 0], tangent: [0, 1, 0], period: 30, offset: 0 }, { dir: [0, 0, 1], tangent: [0, 1, 0], period: 40, offset: 3 }]);
  // Vérification.
  assert.equal(er.count, 640);
  // Libération.
  sun.userData.dispose();
// Fin du test.
});

// Lune : matériau de surface en TSL, carte des tuiles absente au départ.
test('Lune : matériau de surface en TSL', () => {
  // Uniforms des tuiles de la Lune (faux), sans carte.
  const u = { colorMap: { value: null }, colorOn: { value: 0 }, sunV: { value: new THREE.Vector3(1, 0, 0) }, shade: { value: 1 }, earthshine: { value: 0.2 } };
  // Le matériau.
  const m = createMoonSurfaceMaterial(u);
  // Matériau à nœuds, variables partagées.
  assert.equal(m.isNodeMaterial, true); assert.ok(m.fragmentNode); assert.equal(m.userData.uniforms.colorMap, u.colorMap);
// Fin du test.
});
