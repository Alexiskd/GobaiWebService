import assert from 'node:assert/strict';                                                                                 // assertions strictes de Node
import { test } from 'node:test';                                                                                        // lanceur de tests de Node
import { adresseDe, basculer, fenetreDe, fenetreOuverte, fenetres, fenetresDeLaBarre, fenetresDuMenu, sAbonner } from './fenetres.ts';   // fenêtres et adresses

test('chaque fenêtre a son adresse, et chaque adresse rend sa fenêtre', () => {   // une adresse par vue (4.1)
  for (const fenetre of fenetres) {   // les six fenêtres
    assert.equal(adresseDe(fenetre), `/${fenetre}`);                 // « /galerie » pour la Galerie
    assert.equal(fenetreDe(adresseDe(fenetre)), fenetre);            // et retour
  }
  assert.equal(adresseDe(null), '/');                                // aucune fenêtre : l'accueil
  assert.equal(fenetreDe('/'), null);                                // l'accueil n'ouvre rien
  assert.equal(fenetreDe('/galerie/'), 'galerie');                   // la barre finale ne compte pas
  assert.equal(fenetreDe('/terre'), null);                           // une adresse qui n'est pas une fenêtre n'ouvre rien
});

test('la barre et le menu se partagent les fenêtres, sans doublon', () => {   // barre : charte p. 9 ; menu : lecture retenue
  assert.deepEqual([...fenetresDeLaBarre], ['astres', 'itineraire', 'informations']);   // Astres, Trajet, Infos
  assert.deepEqual([...fenetresDuMenu], ['donnees', 'node', 'galerie']);                // Données, Node, Galerie
  assert.deepEqual([...fenetresDeLaBarre, ...fenetresDuMenu].sort(), [...fenetres].sort());   // toutes, une seule fois
});

test('un même bouton ouvre puis ferme sa fenêtre, et l’adresse suit', () => {   // bascule et adresse
  const adresses: string[] = [];                                     // adresses demandées au navigateur
  Object.assign(globalThis, { history: { pushState: (_etat: unknown, _titre: string, adresse: string) => adresses.push(adresse) } });   // faux historique du navigateur
  let annonces = 0;                                                  // nombre de fois où les composants ont été prévenus
  const desabonner = sAbonner(() => {   // un composant abonné
    annonces += 1;                                                   // compte chaque annonce
  });
  basculer('galerie');                                               // premier appui
  assert.equal(fenetreOuverte(), 'galerie');                         // la Galerie est ouverte
  basculer('node');                                                  // une autre fenêtre la remplace
  assert.equal(fenetreOuverte(), 'node');                            // une seule fenêtre à la fois
  basculer('node');                                                  // second appui sur le même bouton
  assert.equal(fenetreOuverte(), null);                              // la fenêtre est fermée
  assert.deepEqual(adresses, ['/galerie', '/node', '/']);            // une adresse par vue
  assert.equal(annonces, 3);                                         // les composants ont suivi chaque changement
  desabonner();                                                      // le composant quitte l'écran
  basculer('astres');                                                // nouveau changement
  assert.equal(annonces, 3);                                         // il n'est plus prévenu
});
