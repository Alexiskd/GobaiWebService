import assert from 'node:assert/strict';                                    // assertions strictes de Node
import { test } from 'node:test';                                           // lanceur de tests de Node
import { gunzipSync } from 'node:zlib';                                     // décompression de la réponse
import type { Traits } from '../contrat/cartes';                            // forme servie
import type { Topologie } from './emprises';                                // forme lue
import { traits, traitsServis } from './traits';                            // fonctions testées

/**
 * Topologie d'essai, au millième de degré : deux carrés de 1° qui partagent un côté, et une île. Le côté commun est une frontière,
 * les autres arcs sont des littoraux ; le premier arc porte un point presque aligné, qui tombe à la simplification.
 */
const TOPOLOGIE: Topologie = {
  transform: { scale: [0.001, 0.001], translate: [0, 40] },                 // entiers en millièmes de degré, à partir de 40° nord
  arcs: [   // arcs de la topologie
    [[1000, 0], [0, 500], [1, 500]],                                        // côté commun, de (1°, 40°) à (1°, 41°), avec un point presque aligné
    [[1000, 1000], [-1000, 0], [0, -1000], [1000, 0]],                      // reste du carré de l'ouest
    [[1000, 0], [1000, 0], [0, 1000], [-1000, 0]],                          // reste du carré de l'est
    [[5000, 0], [100, 0], [0, 100], [-100, 0], [0, -100]],                  // île de 0,1°
  ],
  objects: {   // pays de l'essai
    countries: {   // pays de l'essai
      geometries: [   // un pays par entrée
        { id: '001', type: 'Polygon', arcs: [[0, 1]] },                     // carré de l'ouest
        { id: '002', type: 'MultiPolygon', arcs: [[[2, ~0]], [[3]]] },      // carré de l'est, le côté commun à l'envers, et l'île
        { type: 'Polygon' },                                                // territoire sans géométrie
      ],
    },
  },
};

/** Points d'un arc servi, en degrés : le premier point, puis les écarts cumulés. */
function points(servis: Traits, numero: number): [number, number][] {
  const arc = servis.arcs[numero];                                          // entiers de l'arc
  const liste: [number, number][] = [];                                     // points décodés
  let x = 0;                                                                // abscisse entière cumulée
  let y = 0;                                                                // ordonnée entière cumulée
  for (let i = 0; i < arc.length; i += 2) liste.push([(x += arc[i]) * servis.echelle, (y += arc[i + 1]) * servis.echelle]);   // écarts cumulés, puis degrés
  return liste;                                                             // arc en degrés
}

test('le côté commun à deux pays est une frontière, les autres arcs des littoraux ; les pays gardent leurs anneaux', () => {   // EF-306
  const servis = traits(TOPOLOGIE);                                         // traits de l'essai
  assert.deepEqual(servis.frontieres, [0]);                                 // seul le côté commun
  assert.deepEqual(servis.pays, [[[0, 1]], [[2, ~0]], [[3]]]);              // trois polygones, numéros d'arcs inchangés
  assert.equal(servis.arcs.length, 4);                                      // tous les arcs servis
});

test('les arcs sont simplifiés et codés en entiers, leurs extrémités gardées', () => {   // ENF-05 : réponse légère
  const servis = traits(TOPOLOGIE);                                         // traits de l'essai
  assert.equal(servis.echelle, 0.001);                                      // un millième de degré par unité
  assert.deepEqual(points(servis, 0).map((point) => point.map((v) => Math.round(v * 1000) / 1000)), [[1, 40], [1.001, 41]]);   // le point presque aligné est tombé ; les extrémités restent
  assert.deepEqual(servis.arcs[3].slice(0, 2), [5000, 40000]);              // premier point en entiers, depuis zéro
  assert.equal(servis.arcs[3].length, 10);                                  // cinq points : l'île plus grande que la tolérance reste entière
});

test('la réponse servie est la même, brute ou compressée, et reste légère', () => {   // ENF-05
  const { brute, compressee } = traitsServis();                             // réponse de la Terre
  assert.deepEqual(gunzipSync(compressee), brute);                          // même JSON
  assert.ok(brute.length < 1_500_000 && compressee.length < 600_000);       // un peu plus d'un mégaoctet, moins de la moitié compressé
  const servis = JSON.parse(brute.toString('utf8')) as Traits;              // traits de la Terre
  assert.ok(servis.frontieres.length > 300 && servis.frontieres.length < servis.arcs.length);   // des frontières, et surtout des littoraux
  assert.ok(servis.pays.length > 1000);                                     // continents et îles
  assert.strictEqual(traitsServis(), traitsServis());                       // construite une seule fois
});
