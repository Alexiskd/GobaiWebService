import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyModelUrls, loadFirstModel } from './bodyModelSources.js';

const phobos = { modelOfficial: '/tiles/models/phobos.glb', modelPath: '/models/phobos.glb' };

test('modèle officiel NASA (API) d\'abord, modèle embarqué en secours', () => {
  assert.deepEqual(bodyModelUrls(phobos, '/api/v1'), ['/api/v1/tiles/models/phobos.glb', '/models/phobos.glb']);
  assert.deepEqual(bodyModelUrls(phobos, 'https://api.gobaispace.com/api/v1/'), ['https://api.gobaispace.com/api/v1/tiles/models/phobos.glb', '/models/phobos.glb']);
});

test('sans API ni modèle officiel : le modèle embarqué seul', () => {
  assert.deepEqual(bodyModelUrls(phobos, ''), ['/models/phobos.glb']);
  assert.deepEqual(bodyModelUrls({ modelPath: '/models/x.glb' }, '/api/v1'), ['/models/x.glb']);
  assert.deepEqual(bodyModelUrls(undefined, '/api/v1'), []);
});

test('repli : l\'échec du modèle officiel charge le modèle embarqué', async () => {
  const tried = [];
  const result = await loadFirstModel(['officiel', 'secours'], async (url) => {
    tried.push(url);
    if (url === 'officiel') throw new Error('502');
    return { meshes: 1 };
  });
  assert.deepEqual(tried, ['officiel', 'secours']);
  assert.deepEqual(result, { url: 'secours', info: { meshes: 1 } });
});

test('aucune adresse ne fonctionne : la dernière erreur est transmise', async () => {
  await assert.rejects(loadFirstModel(['a', 'b'], async (url) => { throw new Error(url); }), /b/);
  await assert.rejects(loadFirstModel([], async () => ({})), /Aucune adresse/);
});
