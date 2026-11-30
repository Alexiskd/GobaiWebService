// Tests des points de taille fixe à l'écran (sprites instanciés, compatibles WebGPU) et de leur usage par les étoiles Gaia.

// Importe le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict.
import assert from 'node:assert/strict';
// Importe three.js.
import * as THREE from 'three';
// Importe les points testés.
import { createScreenPoints, pointAttribute } from './screenPoints.js';
// Importe la couche des étoiles Gaia.
import { GaiaStarfieldLayer } from '../../../StarEngine/GaiaStarfieldLayer.js';

// Deux points de 8 px : un sprite instancié deux fois, réglages de PointsMaterial gardés.
test('points à l’écran : sprite instancié, taille et couleur comme PointsMaterial', () => {
  // Deux positions.
  const pos = pointAttribute(new Float32Array([0, 0, 0, 1, 0, 0]));
  // Les points.
  const p = createScreenPoints(pos, { color: 0xff0000, size: 8, depthTest: false });
  // Sprite, deux instances, position lue par instance.
  assert.equal(p.isSprite, true); assert.equal(p.count, 2); assert.ok(p.material.positionNode);
  // Taille en pixels, sans atténuation ; modifiable comme avant.
  assert.equal(p.material.size, 8); assert.equal(p.material.sizeAttenuation, false);
  // Changement de taille.
  p.material.size = 11; assert.equal(p.material.size, 11);
// Fin du test.
});

// Étoiles Gaia : avec la fabrique, des sprites ; le nombre dessiné suit les étoiles, le tampon agrandi est relié.
test('étoiles Gaia : sprites instanciés, nombre dessiné et tampon agrandi', () => {
  // Scène (fausse) et couche.
  const scene = { add() {}, remove() {} };
  // La couche, avec la fabrique de points WebGPU.
  const layer = new GaiaStarfieldLayer({ THREE, scene, parsecToSceneUnits: 10, screenPoints: { create: createScreenPoints } });
  // Sprite, rien de dessiné au départ.
  assert.equal(layer.points.isSprite, true); assert.equal(layer.points.count, 0);
  // 300 étoiles (au-delà de la capacité de départ de 256 : tampon agrandi).
  layer.setStars(Array.from({ length: 300 }, (_, i) => ({ id: `s${i}`, positionPc: { x: i, y: 0, z: 0 }, magnitude: 5 })));
  // 300 sprites dessinés, attributs par instance.
  assert.equal(layer.points.count, 300); assert.equal(layer.positionAttribute.isInstancedBufferAttribute, true);
  // Libération.
  layer.dispose();
// Fin du test.
});
