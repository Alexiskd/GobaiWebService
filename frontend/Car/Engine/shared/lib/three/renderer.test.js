// Tests du moteur de rendu de l'app (migration WebGPU, lot 6) : choix du repli WebGL 2, filtrage anisotrope, contexte
// WebGL pour la sonde de performances. Le moteur lui-même (WebGPURenderer) ne se crée pas sans navigateur.

// Importe le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict.
import assert from 'node:assert/strict';
// Importe les fonctions testées.
import { forceWebGLWanted, glContextOf, isWebGPU, maxAnisotropy, resolveGpuMs } from './renderer.js';
// Importe la sonde de performances.
import { PerfProbe } from '../../../AstreSolideEngine/PerfEngine/perfProbe.jsx';
// Importe les variables TSL lues dans le matériau de chaque objet (graphe partagé).
import { materialTexture, materialUniform } from './tslUniforms.js';
// Importe three.js.
import * as THREE from 'three';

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

// Temps de carte graphique : demandé à three.js, une mesure à la fois, jamais d'erreur.
test('temps GPU : mesure de three.js, une à la fois, null si indisponible', async () => {
  // Moteur sans mesure (pas de réserve de requêtes) : rien.
  assert.equal(resolveGpuMs({ isReady: true, backend: { timestampQueryPool: { render: null } } }), null);
  // Moteur pas prêt : rien.
  assert.equal(resolveGpuMs({ isReady: false, backend: { timestampQueryPool: { render: {} } } }), null);
  // Moteur avec mesure : 3,5 ms.
  const r = { isReady: true, backend: { timestampQueryPool: { render: {} } }, resolveTimestampsAsync: async () => 3.5 };
  // Demande.
  const p = resolveGpuMs(r);
  // Une seule mesure à la fois.
  assert.equal(resolveGpuMs(r), null);
  // Résultat, puis de nouveau disponible.
  assert.equal(await p, 3.5); assert.ok(resolveGpuMs(r));
  // Échec de three.js : null, sans erreur.
  const bad = { isReady: true, backend: { timestampQueryPool: { render: {} } }, resolveTimestampsAsync: async () => { throw new Error('x'); } };
  // Vérification.
  assert.equal(await resolveGpuMs(bad), null);
// Fin du test.
});

// La sonde publie le temps GPU reçu de three.js.
test('sonde : temps GPU reçu de three.js publié dans les mesures', () => {
  // Sonde sans contexte WebGL (WebGPU), sans mesure propre.
  const probe = new PerfProbe(null, { timer: false });
  // Une image avec 4 ms de carte graphique.
  probe.frameStart(16); probe.recordGpu(4);
  // Valeur invalide ignorée.
  probe.recordGpu(NaN);
  // Dernière publication ancienne (la sonde ne publie que deux fois par seconde).
  probe.publishedAt = -1000;
  // Mesures publiées.
  const perf = probe.frameEnd({ render: { calls: 10, triangles: 100 }, memory: { textures: 2, geometries: 3 } });
  // Temps GPU présent.
  assert.equal(perf.gpuMs, 4);
// Fin du test.
});

// Graphe partagé : la valeur et la texture sont celles du matériau de l'objet dessiné.
test('variables par matériau : valeur et texture lues dans material.uniforms avant chaque objet', () => {
  // Nœud d'une valeur, 256 par défaut.
  const size = materialUniform('mapSize', 256);
  // Deux matériaux (faux), le second sans la case.
  const a = { uniforms: { mapSize: { value: 512 } } }, b = { uniforms: {} };
  // Mise à jour avant l'objet du premier, puis du second.
  size.update({ material: a }); assert.equal(size.value, 512);
  size.update({ material: b }); assert.equal(size.value, 256);
  // Texture : celle du matériau, sinon une texture vide (jamais null).
  const tex = new THREE.Texture(), node = materialTexture('map', null);
  // Premier matériau.
  node.update({ material: { uniforms: { map: { value: tex } } } }); assert.equal(node.value, tex);
  // Matériau sans texture.
  node.update({ material: b }); assert.ok(node.value && node.value !== tex);
// Fin du test.
});
