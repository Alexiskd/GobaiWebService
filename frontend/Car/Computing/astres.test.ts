import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import type { Astre, Trajet } from '@contrat/astres';                     // forme du listing
import { axes, positionRelative, positions, revolution, trace, type Point } from './astres.ts';   // fonctions testées et point de l'espace

/** Trajet d'essai : un cercle de 1 000 km servi en huit positions, un tour en 8 secondes à partir de l'instant 0. */
const CERCLE: Trajet = {
  debut: 0, periode: 8000, echelle: 1,                                    // un tour, unité d'un km
  points: [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [Math.round(1000 * Math.cos((k * Math.PI) / 4)), Math.round(1000 * Math.sin((k * Math.PI) / 4)), 0]), // huit points du cercle
};

/** Écart entre deux points, en km. */
function ecart(a: number[], b: number[]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);               // distance euclidienne
}

test('la position passe exactement par chaque position servie', () => {   // l'interpolation ne déplace pas les points du serveur
  assert.ok(ecart(positionRelative(CERCLE, 0), [1000, 0, 0]) < 1e-9);     // premier point
  assert.ok(ecart(positionRelative(CERCLE, 2000), [0, 1000, 0]) < 1e-9);  // un quart de tour plus tard
});

test('entre deux positions servies, l’astre suit la courbe et le trajet se répète', () => {   // révolution entière, puis la suivante
  const milieu = positionRelative(CERCLE, 500);                           // entre le premier et le deuxième point
  assert.ok(Math.abs(Math.hypot(...milieu) - 1000) < 15);                 // reste près du cercle, à moins de 1,5 %
  assert.ok(ecart(positionRelative(CERCLE, 500 + 3 * 8000), milieu) < 1e-6);   // trois tours plus tard, même place
  assert.ok(ecart(positionRelative(CERCLE, 500 - 8000), milieu) < 1e-6);  // avant le premier point aussi
});

test('chaque satellite est placé autour de son parent', () => {   // composition des positions
  const astre = (id: string, parent: string | null, trajet: Trajet | null): Astre => ({ id, parent, trajet, noms: { fr: id, en: id }, famille: 'satellite', rayons: [1, 1, 1], sens: 'direct', gm: null, perivolume: null, rotation: null, couches: [], calques: [], relief: null, ombre: null, continents: null, atmosphere: null, modele: null }); // astre d'essai
  const places = positions([astre('soleil', null, null), astre('terre', 'soleil', CERCLE), astre('lune', 'terre', { ...CERCLE, echelle: 0.1 })], 2000); // trois niveaux
  assert.deepEqual(places.get('soleil'), [0, 0, 0]);                      // le Soleil au centre
  assert.ok(ecart(places.get('terre') ?? [], [0, 1000, 0]) < 1e-9);       // la Terre sur son orbite
  assert.ok(ecart(places.get('lune') ?? [], [0, 1100, 0]) < 1e-9);        // la Lune à 100 km de la Terre, même phase
});

test('le tracé d’une orbite est une boucle fine qui passe par les positions servies', () => {   // EF-104
  const sommets = trace(CERCLE, 4);                                       // quatre points par intervalle
  assert.equal(sommets.length, (8 * 4 + 1) * 3);                          // 32 points, plus le retour au départ
  assert.deepEqual([...sommets.slice(0, 3)], [1000, 0, 0]);               // départ sur la première position servie
  assert.deepEqual([...sommets.slice(-3)], [1000, 0, 0]);                 // arrivée au même point : la boucle est fermée
  assert.deepEqual([...sommets.slice(12, 15)], [707, 707, 0]);            // quatre points plus loin : la deuxième
});

test('les axes de l’astre tournent autour de son pôle à la vitesse servie', () => {   // rotation servie par le serveur
  const rotation = { debut: 0, pole: [0, 0, 1] as Point, meridien: [1, 0, 0] as Point, vitesse: 360 };   // un tour par jour, pôle sur z
  const [x, y, z] = axes(rotation, 0);                                    // à l'instant servi
  assert.ok(ecart(x, [1, 0, 0]) < 1e-12 && ecart(y, [0, 1, 0]) < 1e-12 && ecart(z, [0, 0, 1]) < 1e-12);   // les axes servis
  const [quart] = axes(rotation, 6 * 3_600_000);                          // six heures plus tard
  assert.ok(ecart(quart, [0, 1, 0]) < 1e-12);                             // un quart de tour vers l'est
  const [arriere] = axes({ ...rotation, vitesse: -360 }, 6 * 3_600_000);  // rotation rétrograde
  assert.ok(ecart(arriere, [0, -1, 0]) < 1e-12);                          // un quart de tour vers l'ouest
});

test('le globe d’un astre triaxial prend l’équateur moyen et garde son pôle ; celui d’un astre de révolution ne change pas', () => {   // CesiumJS
  assert.deepEqual(revolution([208, 196, 190]), [202, 202, 190]);         // comme Mimas, allongé vers Saturne
  assert.deepEqual(revolution([3396.19, 3396.19, 3376.2]), [3396.19, 3396.19, 3376.2]);   // Mars, déjà de révolution
});
