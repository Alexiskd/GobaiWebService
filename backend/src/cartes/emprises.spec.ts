import assert from 'node:assert/strict';                                    // assertions strictes de Node
import { test } from 'node:test';                                           // lanceur de tests de Node
import { contours, dansLeCadre, simplifier, type Topologie } from './emprises';   // fonctions testées

/**
 * Topologie d'essai, au millième de degré : un carré de 10° dont un côté porte un point presque aligné, une île plus petite
 * que la tolérance, et un carré de 1° fait de deux arcs, le second parcouru à l'envers.
 */
const TOPOLOGIE: Topologie = {
  transform: { scale: [0.001, 0.001], translate: [0, 40] },                 // entiers en millièmes de degré, à partir de 40° nord
  arcs: [   // arcs de la topologie
    [[0, 0], [5000, 1], [5000, -1], [0, 10000], [-10000, 0], [0, -10000]],  // carré de 0 à 10° est, de 40 à 50° nord
    [[20000, 0], [5, 0], [0, 5], [-5, 0], [0, -5]],                         // île de 5 millièmes de degré
    [[30000, 0], [1000, 0], [0, 1000]],                                     // moitié sud-est du petit carré
    [[30000, 0], [0, 1000], [1000, 0]],                                     // moitié nord-ouest, dans le même sens
  ],
  objects: {   // pays de l'essai
    countries: {   // pays de l'essai
      geometries: [   // un pays par entrée
        { id: '001', type: 'MultiPolygon', arcs: [[[0]], [[1]]] },           // le grand carré et l'île
        { id: '003', type: 'Polygon', arcs: [[2, ~3]] },                     // le petit carré : le second arc à l'envers
        { type: 'Polygon', arcs: [[0]] },                                    // territoire sans code
      ],
    },
  },
};

/** Garde toutes les zones. */
const TOUT = (): boolean => true;

test('les arcs se décodent : écarts cumulés, échelle, arcs mis bout à bout et parcourus à l’envers', () => {   // World Atlas
  const pays = contours(TOPOLOGIE, { '001': TOUT, '003': TOUT });          // deux pays demandés
  assert.deepEqual(pays.get('003'), [[[[30, 40], [31, 40], [31, 41], [30, 41], [30, 40]]]]);   // le petit carré, refermé
  assert.deepEqual([...pays.keys()].sort(), ['001', '003']);                // le territoire sans code n'est jamais servi
});

test('la simplification garde les coins, retire les points presque alignés et les îles trop petites', () => {   // emprises légères
  const [grand] = contours(TOPOLOGIE, { '001': TOUT }).get('001') ?? [];   // le grand carré, seule zone restante
  assert.deepEqual(grand, [[[0, 40], [10, 40], [10, 50], [0, 50], [0, 40]]]);   // le point à un millième de degré du côté tombe
  assert.equal(contours(TOPOLOGIE, { '001': TOUT }).get('001')?.length, 1);   // l'île, plus petite que la tolérance, disparaît
  const pointe = simplifier([[0, 0], [1, 0.5], [2, 0], [2, 2], [0, 2], [0, 0]], 0.01);   // un sommet à 0,5° du côté
  assert.deepEqual(pointe[1], [1, 0.5]);                                    // il reste
});

test('un filtre écarte des zones, et le cadre se lit sur le contour extérieur', () => {   // la Guyane hors de l'emprise de l'IGN
  assert.deepEqual(contours(TOPOLOGIE, { '001': (zone) => !dansLeCadre(zone, [-1, 39, 11, 51]) }).get('001'), []);   // le carré est dans ce cadre
  assert.equal(dansLeCadre([[[0, 40], [10, 40], [10, 50], [0, 40]]], [0, 40, 10, 50]), true);   // bords compris
  assert.equal(dansLeCadre([[[0, 40], [10, 40], [10, 50], [0, 40]]], [0, 40, 9, 50]), false);   // un point dépasse
});
