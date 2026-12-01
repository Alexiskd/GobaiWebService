// Tests de la sphère de position (node --test via tsx).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL_MARKS, aimOf, deviceAxes, drawBall, levelAxes, projectDirection, visibleMarks } from './positionBall.jsx';

// Égalité à un millième près.
const near = (a, b) => Math.abs(a - b) < 1e-3;
const N = [0, 1, 0], E = [1, 0, 0], UP = [0, 0, 1];

test('téléphone à plat pointé vers le nord : le nord au centre, l’est à droite, le zénith en haut', () => {
  const axes = deviceAxes({ alpha: 0, beta: 0, gamma: 0, absolute: true });
  const n = projectDirection(axes, N), e = projectDirection(axes, E), up = projectDirection(axes, UP);
  assert.ok(near(n.depth, 1) && near(n.x, 0) && near(n.y, 0));
  assert.ok(near(e.x, 1) && near(e.depth, 0));
  assert.ok(near(up.y, 1) && near(up.depth, 0));
  // Mêmes axes qu'un téléphone à plat sans gyroscope, cap au nord.
  const flat = levelAxes(0);
  for (const k of ['x', 'y', 'z']) for (let i = 0; i < 3; i++) assert.ok(near(axes[k][i], flat[k][i]));
  // Cap et hauteur visés.
  assert.ok(near(aimOf(axes).headingDeg, 0) && near(aimOf(axes).elevationDeg, 0));
});

test('cap : tourner le téléphone vers l’est amène E au centre (Android et iPhone)', () => {
  // Android : alpha compte dans le sens inverse des aiguilles ; 270° = haut vers l'est.
  const android = deviceAxes({ alpha: 270, beta: 0, gamma: 0, absolute: true });
  assert.ok(near(projectDirection(android, E).depth, 1));
  assert.ok(near(aimOf(android).headingDeg, 90));
  // Le nord passe à gauche.
  assert.ok(near(projectDirection(android, N).x, -1));
  // iPhone : le cap magnétique remplace alpha (qui n'est pas calé sur le nord).
  const iphone = deviceAxes({ alpha: 12, beta: 0, gamma: 0, webkitCompassHeading: 90 });
  assert.ok(near(projectDirection(iphone, E).depth, 1));
  // Sans gyroscope : le cap seul donne les mêmes axes.
  assert.ok(near(projectDirection(levelAxes(90), E).depth, 1));
  // Aucun angle : rien.
  assert.equal(deviceAxes({}), null);
  assert.equal(deviceAxes(null), null);
});

test('hauteur et bascule : lever le haut fait descendre l’horizon, pencher à droite le fait tourner', () => {
  // Haut du téléphone levé de 30° : le nord passe sous le centre, le zénith se rapproche.
  const up30 = deviceAxes({ alpha: 0, beta: 30, gamma: 0, absolute: true });
  assert.ok(projectDirection(up30, N).y < -0.4 && projectDirection(up30, N).depth > 0.8);
  assert.ok(near(aimOf(up30).elevationDeg, 30));
  // Téléphone dressé (90°) : le zénith au centre.
  const upright = deviceAxes({ alpha: 0, beta: 90, gamma: 0, absolute: true });
  assert.ok(near(projectDirection(upright, UP).depth, 1));
  // Penché de 30° sur la droite : l'horizon penche, son côté droit (l'est) monte, comme vu d'un avion qui vire à droite.
  const roll = deviceAxes({ alpha: 0, beta: 0, gamma: 30, absolute: true });
  const e = projectDirection(roll, E);
  assert.ok(e.x > 0.8 && e.y > 0.4);
  // Les trois axes restent perpendiculaires et de longueur 1, quels que soient les angles.
  for (const ev of [{ alpha: 33, beta: -70, gamma: 48 }, { alpha: 200, beta: 120, gamma: -80 }]) {
    const a = deviceAxes({ ...ev, absolute: true }), d = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    assert.ok(near(d(a.x, a.x), 1) && near(d(a.y, a.y), 1) && near(d(a.z, a.z), 1));
    assert.ok(near(d(a.x, a.y), 0) && near(d(a.y, a.z), 0) && near(d(a.x, a.z), 0));
  }
});

test('repères visibles : seulement ceux qui sont devant ; dessin sans erreur', () => {
  // À plat vers le nord : N au centre ; E, O, H, B sur le bord (cachés) ; S derrière.
  assert.deepEqual(visibleMarks(levelAxes(0)).map((m) => m.label), ['N']);
  // Vers le nord-est, levé de 45° : N, E et H devant.
  const marks = visibleMarks(deviceAxes({ alpha: 315, beta: 45, gamma: 0, absolute: true })).map((m) => m.label).sort();
  assert.deepEqual(marks, ['E', 'H', 'N']);
  assert.equal(BALL_MARKS.length, 6);
  // Dessin dans un faux canevas : le centre est opaque, les coins transparents, les lettres visibles écrites.
  const calls = [], size = 40;
  let image = null;
  const ctx = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (img) => { image = img; } }, { get: (o, k) => (k in o ? o[k] : (...a) => calls.push([k, ...a])), set: (o, k, v) => { o[k] = v; return true; } });
  drawBall(ctx, size, levelAxes(0));
  const alphaAt = (x, y) => image.data[(y * size + x) * 4 + 3];
  assert.equal(alphaAt(size / 2, size / 2), 255);
  assert.equal(alphaAt(0, 0), 0);
  assert.ok(calls.some((c) => c[0] === 'fillText' && c[1] === 'N'));
  assert.ok(!calls.some((c) => c[0] === 'fillText' && c[1] === 'S'));
  // Moitié haute : ciel (bleu dominant) ; moitié basse : sol (sombre).
  const px = (x, y) => [...image.data.slice((y * size + x) * 4, (y * size + x) * 4 + 3)];
  assert.ok(px(size / 2, 8)[2] > 150);
  assert.ok(px(size / 2, size - 8)[2] < 80);
});
