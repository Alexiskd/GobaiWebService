import assert from 'node:assert/strict';                                    // assertions strictes de Node
import { test } from 'node:test';                                           // lanceur de tests de Node
import { palette } from '../../../Fairing/theme/palette.js';                 // gris de la cartographie
import { cadreDuNom, echelle, largeur, placer, voieDe, VOIES } from './rues.ts';   // fonctions testées

test('les voies vont du blanc au plus discret, chacune à partir de son niveau ; les rues piétonnes en sont, les sentiers non', () => {   // EF-306 ; charte p. 6
  assert.equal(VOIES[0].classe, 'motorway');                                // l'autoroute d'abord
  assert.equal(palette.carto[VOIES[0].gris], '#FFFFFF');                    // en blanc
  const gris = VOIES.map((voie) => Number.parseInt(palette.carto[voie.gris].slice(1, 3), 16));   // valeur de chaque gris
  assert.ok(gris.every((valeur, rang) => rang === 0 || valeur <= gris[rang - 1]));   // de plus en plus discret
  assert.ok(VOIES.every((voie) => voie.nom >= voie.niveau));                // un nom n'arrive jamais avant sa voie
  assert.equal(voieDe({ class: 'path', subclass: 'pedestrian' })?.classe, 'pieton');   // rue piétonne
  assert.equal(voieDe({ class: 'path', subclass: 'footway' }), undefined);  // sentier : non dessiné
  assert.equal(voieDe({ class: 'rail' }), undefined);                       // voie ferrée : non dessinée
});

test('une voie s’élargit de √2 à chaque niveau, sans jamais devenir plus fine qu’un trait visible', () => {   // lisibilité
  const autoroute = VOIES[0];                                               // autoroute
  assert.equal(largeur(autoroute, 14), autoroute.largeur);                  // largeur de référence
  assert.ok(Math.abs(largeur(autoroute, 16) / largeur(autoroute, 14) - 2) < 1e-9);   // deux niveaux : deux fois plus large
  assert.equal(largeur(autoroute, 4), 0.75);                                // jamais sous 0,75 px
});

test('une tuile plus fine que les données en dessine une partie, agrandie', () => {   // rues nettes jusqu'au sol
  assert.deepEqual(echelle(5, 7, 14, 14, 4096, 256), { facteur: 1 / 16, dx: -0, dy: -0 });   // même niveau : la tuile entière
  const fine = echelle(4 * 3 + 1, 4 * 5 + 2, 16, 14, 4096, 256);           // niveau 16, dans la tuile (3, 5) du niveau 14
  assert.equal(fine.facteur, 0.25);                                         // quatre fois plus grand
  assert.deepEqual([fine.dx, fine.dy], [-256, -512]);                       // deuxième colonne, troisième rangée de la tuile des données
});

test('un nom se pose au milieu d’une ligne droite, jamais à l’envers ; une ligne trop courte ou trop courbe n’en reçoit pas', () => {   // EF-306
  const droite = placer([0, 0, 100, 0], 40);                                // ligne horizontale vers l'est
  assert.deepEqual(droite, { x: 50, y: 0, angle: 0 });                      // au milieu, à plat
  const versOuest = placer([100, 50, 0, 50], 40);                           // la même, parcourue vers l'ouest
  assert.ok(versOuest && Math.abs(versOuest.angle) < 1e-9);                 // le nom reste à l'endroit
  const montee = placer([0, 100, 0, 0], 40);                                // ligne verticale, parcourue vers le haut
  assert.ok(montee && Math.abs(Math.abs(montee.angle) - Math.PI / 2) < 1e-9);   // le nom se lit de bas en haut ou de haut en bas, jamais à l'envers
  assert.equal(placer([0, 0, 30, 0], 40), null);                            // ligne trop courte
  assert.equal(placer([0, 0, 20, 20, 40, 0, 60, 20, 80, 0], 60), null);    // ligne en zigzag : trop courbe
});

test('le cadre d’un nom tourné l’enveloppe, marge comprise', () => {   // aucun nom sur un autre
  assert.deepEqual(cadreDuNom(50, 50, 0, 40, 10), [27, 42, 73, 58]);       // à plat : 40 × 10, plus 3 px de marge
  const [gauche, haut, droite, bas] = cadreDuNom(50, 50, Math.PI / 2, 40, 10);   // debout
  assert.ok(Math.abs(droite - gauche - 16) < 1e-9 && Math.abs(bas - haut - 46) < 1e-9);   // largeur et hauteur échangées
});
