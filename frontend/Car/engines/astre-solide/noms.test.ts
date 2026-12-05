import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import type { Lieu } from '@contrat/cartes';                             // lieu nommé
import type { Pose } from './globe.ts';                                   // pose de la caméra
import { placerNoms, pointDuLieu } from './noms.ts';                     // noms des continents

/** Demi-axes de la Terre, en km. */
const RAYONS = [6378, 6378, 6357] as const;

/** Caméra au-dessus du golfe de Guinée, à 31 449 km du centre, le nord en haut, sur un écran de 1 280 × 720 : la Terre cadrée à l'ouverture. */
const POSE: Pose = { position: [31_449, 0, 0], regard: [-1, 0, 0], haut: [0, 0, 1], ouverture: Math.PI / 4, proportions: 1280 / 720 };

/** Altitudes du fondu des noms des continents, en m : entiers au-dessus de 3 000 km, effacés sous 1 500 km. */
const DISPARITION: [number, number] = [3_000_000, 1_500_000];

/** Un lieu d'essai. */
function lieu(nom: string, longitude: number, latitude: number): Lieu {
  return { noms: { fr: nom, en: nom }, longitude, latitude };             // même nom dans les deux langues
}

test('un lieu se pose sur l’ellipsoïde de l’astre, à sa longitude et à sa latitude', () => {   // repère de l'astre : méridien d'origine, est, pôle
  assert.deepEqual(pointDuLieu(lieu('', 0, 0), RAYONS).point, [6378, 0, 0]);   // méridien d'origine, à l'équateur
  const [x, y] = pointDuLieu(lieu('', 90, 0), RAYONS).point;              // un quart de tour vers l'est
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y - 6378) < 1e-9);             // sur l'axe de l'est
  assert.ok(Math.abs(pointDuLieu(lieu('', 0, 90), RAYONS).point[2] - 6357) < 1e-9);   // au pôle, le demi-axe polaire
});

test('chaque nom se pose au centre de son lieu ; il s’efface vers l’horizon et se cache derrière la Terre', () => {   // EF-312
  const [centre, nord, est, derriere, bord, horizon] = placerNoms([lieu('centre', 0, 0), lieu('nord', 0, 30), lieu('est', 30, 0), lieu('derrière', 180, 0), lieu('bord', 60, 0), lieu('horizon', 72, 0)], RAYONS, POSE, 1280, 720, 25_071_000, DISPARITION);   // vus à l'ouverture
  assert.deepEqual(centre, { x: 640, y: 360, opacite: 1 });               // le lieu sous la caméra, au centre de l'écran, entier
  assert.ok(nord && nord.y < 360 && Math.abs(nord.x - 640) < 1e-6);       // le nord en haut
  assert.ok(est && est.x > 640 && Math.abs(est.y - 360) < 1e-6);          // l'est à droite
  assert.equal(derriere, null);                                           // de l'autre côté de la Terre : caché
  assert.ok(bord && bord.opacite > 0 && bord.opacite < 1, JSON.stringify(bord));   // vers l'horizon : en partie effacé
  assert.equal(horizon, null);                                            // tout près de l'horizon : effacé, pour ne pas déborder du globe
});

test('les noms s’effacent quand la caméra descend, et quand la Terre est trop petite à l’écran pour les porter', () => {   // EF-312 ; 4.1 : l'altitude seule décide
  const lieux = [lieu('centre', 0, 0)];                                   // un lieu sous la caméra
  assert.deepEqual(placerNoms(lieux, RAYONS, { ...POSE, position: [7_378, 0, 0] }, 1280, 720, 1_000_000, DISPARITION), [null]);   // à 1 000 km : effacé
  const moitie = placerNoms(lieux, RAYONS, { ...POSE, position: [8_628, 0, 0] }, 1280, 720, 2_250_000, DISPARITION)[0];   // à mi-fondu
  assert.ok(moitie && Math.abs(moitie.opacite - 0.5) < 1e-9);             // à demi effacé
  assert.deepEqual(placerNoms(lieux, RAYONS, { ...POSE, position: [100_000, 0, 0] }, 1280, 720, 93_622_000, DISPARITION), [null]);   // à 100 000 km, la Terre fait 55 px de rayon : effacé
});
