// Tests du moteur de rendu de l'app (migration WebGPU, lot 6) : choix du repli WebGL 2, filtrage anisotrope, contexte
// WebGL pour la sonde de performances. Le moteur lui-même (WebGPURenderer) ne se crée pas sans navigateur.

// Importe le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict.
import assert from 'node:assert/strict';
// Importe les fonctions testées.
import { forceWebGLWanted, glContextOf, isWebGPU, maxAnisotropy } from './renderer.js';

// Repli WebGL 2 seulement sur demande dans l'adresse.
test('repli WebGL 2 : ?rendu=webgl, sinon WebGPU', () => {
  // Demandé.
  assert.equal(forceWebGLWanted('?rendu=webgl'), true); assert.equal(forceWebGLWanted('?a=1&rendu=WebGL'), true);
  // Pas demandé.
  assert.equal(forceWebGLWanted(''), false); assert.equal(forceWebGLWanted('?rendu=webgpu'), false);
// Fin du test.
});

// Filtrage anisotrope : WebGPURenderer, ancien WebGLRenderer, ou 1.
test('filtrage anisotrope : WebGPU, WebGL ou 1 par défaut', () => {
  // WebGPURenderer.
  assert.equal(maxAnisotropy({ getMaxAnisotropy: () => 16 }), 16);
  // Ancien WebGLRenderer.
  assert.equal(maxAnisotropy({ capabilities: { getMaxAnisotropy: () => 8 } }), 8);
  // Inconnu.
  assert.equal(maxAnisotropy(null), 1);
// Fin du test.
});

// Contexte WebGL : seulement en repli WebGL 2 (mesure du temps GPU), null en WebGPU.
test('contexte WebGL de la sonde : repli WebGL 2 oui, WebGPU non', () => {
  // Faux contexte.
  const gl = { createQuery() {} };
  // Repli WebGL 2.
  assert.equal(glContextOf({ backend: { isWebGLBackend: true, gl } }), gl);
  // WebGPU.
  assert.equal(glContextOf({ backend: { isWebGPUBackend: true } }), null); assert.equal(isWebGPU({ backend: { isWebGPUBackend: true } }), true);
  // Ancien WebGLRenderer.
  assert.equal(glContextOf({ getContext: () => gl }), gl);
// Fin du test.
});
