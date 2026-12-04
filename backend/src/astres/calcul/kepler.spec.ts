import assert from 'node:assert/strict';                     // assertions strictes de Node
import { test } from 'node:test';                            // lanceur de tests de Node
import { excentrique, position, trajet, type Orbite } from './kepler';   // fonctions testées

/** Orbite d'essai : cercle de 1 000 km dans le plan de l'écliptique, un tour en 1 000 secondes. */
const cercle: Orbite = { epoque: 0, a: 1000, e: 0, i: 0, noeud: 0, periastre: 0, anomalie: 0, mouvement: 0.36 };

/** Vérifie qu'une position tombe à moins d'un mètre de celle attendue. */
function proche(obtenue: number[], attendue: number[]): void {
  const ecart = Math.hypot(...obtenue.map((valeur, k) => valeur - attendue[k]));   // distance en km
  assert.ok(ecart < 1e-3, `${obtenue.join(', ')} au lieu de ${attendue.join(', ')}`); // message lisible en cas d'échec
}

test('l’équation de Kepler est résolue, même pour une orbite très allongée', () => {   // méthode de Newton
  for (const e of [0, 0.2, 0.9]) {                           // cercle, ellipse, orbite de comète
    for (const M of [-3, -1, 0, 0.5, 2, 3.1, 10]) {          // anomalies moyennes, au-delà d'un tour compris
      const E = excentrique(M, e);                           // solution calculée
      assert.ok(Math.abs(Math.sin((E - e * Math.sin(E) - M) / 2)) < 1e-12);   // E − e·sin E = M, à un tour près
    }
  }
});

test('sur un cercle, l’astre fait le tour en une période', () => {   // mouvement uniforme
  proche(position(cercle, 0), [1000, 0, 0]);                 // départ sur l'axe x
  proche(position(cercle, 250_000), [0, 1000, 0]);           // un quart de tour plus tard
  proche(position(cercle, 500_000), [-1000, 0, 0]);          // un demi-tour
});

test('le périastre est au plus près, l’apoastre au plus loin', () => {   // ellipse d'excentricité 0,5
  const ellipse = { ...cercle, e: 0.5 };                     // même orbite, allongée
  proche(position(ellipse, 0), [500, 0, 0]);                 // a(1 − e) au périastre
  proche(position(ellipse, 500_000), [-1500, 0, 0]);         // a(1 + e) à l'apoastre
});

test('l’inclinaison et le nœud orientent le plan de l’orbite', () => {   // orbite polaire, nœud à 90°
  const polaire = { ...cercle, i: 90, noeud: 90 };           // plan vertical contenant l'axe y
  proche(position(polaire, 0), [0, 1000, 0]);                // au nœud ascendant
  proche(position(polaire, 250_000), [0, 0, 1000]);          // au plus haut au-dessus de l'écliptique
});

test('un trajet décrit une révolution en entiers de six chiffres au plus', () => {   // forme servie
  const { debut, periode, echelle, points } = trajet(cercle, 5000, 8);   // huit positions
  assert.equal(debut, 5000);                                 // premier point à l'instant demandé
  assert.equal(periode, 1_000_000);                          // un tour en 1 000 secondes
  assert.equal(points.length, 24);                           // trois coordonnées par position
  assert.equal(Math.max(...points.map(Math.abs)), 999_999);  // la plus grande coordonnée occupe six chiffres
  assert.ok(points.every(Number.isInteger));                 // aucun chiffre après la virgule
  assert.deepEqual(points.slice(0, 3), position(cercle, 5000).map((valeur) => Math.round(valeur / echelle))); // premier point : la position de départ
  assert.deepEqual(trajet(cercle, 5000 + periode, 8).points, points);   // une période plus tard, le même trajet
});
