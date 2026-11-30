// Test du lot 4 de la migration WebGPU : ruban d'orbite en TSL (sommet et pixel calculés), mise en avant inchangée.

// Importe le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict.
import assert from 'node:assert/strict';
// Importe le ruban et ses réglages.
import { OrbitRibbon } from './orbitRibbon.jsx';
// Importe le style des tracés.
import { ORBIT_STYLE } from './orbitRibbonMath.jsx';

// Ruban : matériau à nœuds avec sommet et pixel ; setFocused modifie ses variables.
test('ruban d\\'orbite : matériau TSL, mise en avant', () => {
  // Trois points.
  const r = new OrbitRibbon({ points: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0]) });
  // Matériau à nœuds, sommet et pixel calculés.
  assert.equal(r.material.isNodeMaterial, true); assert.ok(r.material.vertexNode && r.material.fragmentNode);
  // Deux segments instanciés.
  assert.equal(r.mesh.geometry.instanceCount, 2);
  // Mise en avant : trait plus épais.
  r.setFocused(true);
  // Vérification.
  assert.equal(r.uniforms.width.value, ORBIT_STYLE.focusWidth);
  // Libération.
  r.dispose();
// Fin du test.
});
