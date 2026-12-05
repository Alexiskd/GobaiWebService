import assert from 'node:assert/strict';                                    // assertions strictes de Node
import { test } from 'node:test';                                           // lanceur de tests de Node
import type { Traits } from '@contrat/cartes';                              // forme servie
import { cadrageDeTuile, preparer, proches, tracerPays, tracerTraits } from './traits.ts';   // fonctions testées

/**
 * Traits d'essai, au millième de degré : deux carrés de 1° qui partagent un côté (une frontière), et un arc posé
 * sur l'antiméridien, comme Natural Earth en trace pour couper les terres.
 */
const SERVIS: Traits = {
  echelle: 0.001,                                                           // un millième de degré par unité
  arcs: [   // arcs codés en entiers
    [1000, 40000, 0, 1000],                                                 // côté commun : (1°, 40°) → (1°, 41°)
    [1000, 41000, -1000, 0, 0, -1000, 1000, 0],                             // reste du carré de l'ouest
    [1000, 40000, 1000, 0, 0, 1000, -1000, 0],                              // reste du carré de l'est
    [179900, 60000, 100, 0, 0, 1000, -100, 0],                              // vers l'antiméridien, le long de lui, puis retour
  ],
  frontieres: [0],                                                          // seul le côté commun
  pays: [[[0, 1]], [[2, ~0]]],                                              // deux carrés, le second parcourant le côté commun à l'envers
};

/** Chemin qui note ses commandes, à la place d'une toile. */
function chemin() {
  const commandes: string[] = [];                                           // commandes reçues
  return {   // chemin d'essai
    commandes,                                                              // lues par le test
    moveTo: (x: number, y: number) => commandes.push(`M${x.toFixed(1)},${y.toFixed(1)}`),   // début d'un trait
    lineTo: (x: number, y: number) => commandes.push(`L${x.toFixed(1)},${y.toFixed(1)}`),   // trait prolongé
    closePath: () => commandes.push('Z'),                                   // anneau refermé
  } as unknown as CanvasPath & { commandes: string[] };   // assez de chemin pour les fonctions testées
}

test('les arcs se décodent en degrés, les anneaux des pays se referment, chaque arc garde sa nature', () => {   // EF-306
  const reseau = preparer(SERVIS);                                          // traits prêts
  assert.deepEqual([...reseau.arcs[0]].map((v) => Math.round(v * 1000) / 1000), [1, 40, 1, 41]);   // écarts cumulés, en degrés
  assert.deepEqual([...reseau.frontiere], [1, 0, 0, 0]);                    // une frontière, puis des littoraux
  const est = [...reseau.pays[1][0]].map((v) => Math.round(v * 1000) / 1000);   // anneau du carré de l'est
  assert.deepEqual(est.slice(-4), [1, 41, 1, 40]);                          // le côté commun, parcouru à l'envers, referme l'anneau
  assert.deepEqual([...reseau.cadresPays.subarray(0, 4)].map((v) => Math.round(v * 1000) / 1000), [0, 40, 1, 41]);   // cadre du carré de l'ouest
});

test('l’index rend les éléments proches d’un cadre, chacun une fois', () => {   // tuiles rapides à dessiner
  const reseau = preparer(SERVIS);                                          // traits prêts
  assert.deepEqual(proches(reseau.casesArcs, reseau.cadresArcs, 0.5, 40.5, 1.5, 40.6).sort(), [0, 1, 2]);   // les trois arcs des carrés
  assert.deepEqual(proches(reseau.casesArcs, reseau.cadresArcs, 170, 55, 180, 65), [3]);   // l'arc de l'antiméridien seul
  assert.deepEqual(proches(reseau.casesPays, reseau.cadresPays, -10, -10, -5, -5), []);   // loin de tout pays
});

test('le cadrage d’une tuile place les degrés en pixels Web Mercator', () => {   // même grille que les tuiles
  const monde = cadrageDeTuile(0, 0, 0, 256);                               // le monde entier sur 256 pixels
  assert.equal(monde.x(0), 128);                                            // méridien d'origine au milieu
  assert.ok(Math.abs(monde.y(0) - 128) < 1e-9);                             // équateur au milieu
  assert.ok(Math.abs(monde.y(85.0511287798)) < 1e-6);                       // bord nord de la projection
  assert.ok(Math.abs(monde.y(89)) < 1e-6);                                  // au-delà, borné au bord
  const garde = cadrageDeTuile(1, 1, 1, 256, 8);                            // quart sud-est, élargi de 8 pixels
  assert.equal(garde.x(0), 8);                                              // le méridien d'origine passe à 8 pixels du bord
  assert.ok(garde.degres[0] < 0 && garde.degres[2] === 180 + (8 / 512) * 360);   // le cadre déborde de la bande de garde
});

test('les traits se tracent par nature, et les côtés posés sur l’antiméridien sont sautés', () => {   // Natural Earth y coupe les terres
  const reseau = preparer(SERVIS);                                          // traits prêts
  const frontieres = chemin();                                              // chemin des frontières
  tracerTraits(frontieres, reseau, true, cadrageDeTuile(0, 0, 0, 256), 0);  // le monde entier
  assert.equal(frontieres.commandes.length, 2);                             // un trait : le côté commun
  const littoraux = chemin();                                               // chemin des littoraux
  tracerTraits(littoraux, reseau, false, cadrageDeTuile(0, 0, 0, 256), 0);  // le monde entier
  const sauts = littoraux.commandes.filter((commande) => commande.startsWith('M'));   // débuts de trait
  assert.equal(sauts.length, 4);                                            // un par carré, deux sur l'arc de l'antiméridien : le côté posé dessus n'est pas tracé
  const pays = chemin();                                                    // chemin des pays
  tracerPays(pays, reseau, cadrageDeTuile(0, 0, 0, 256));                   // le monde entier
  assert.equal(pays.commandes.filter((commande) => commande === 'Z').length, 2);   // deux anneaux refermés
});
