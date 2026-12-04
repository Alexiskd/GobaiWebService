import assert from 'node:assert/strict';                                          // assertions strictes de Node
import { after, before, test } from 'node:test';                                  // lanceur de tests de Node
import { fuseauOuIlEst, observerPage, trouverChrome } from './chrome';            // Chrome sans écran, piloté par le test
import { pixel } from './png';                                                    // lecture d'une capture d'écran
import { lancerServeur, type Serveur } from './serveur';                          // serveur compilé, démarré pour le test

const chrome = trouverChrome();                                                   // navigateur présent sur la machine, '' sinon
const sansChrome = chrome ? false : 'Google Chrome est absent de cette machine';  // la CI en a un ; ailleurs ces tests sont sautés
let serveur: Serveur;                                                             // site démarré comme en production, sources muettes

before(async () => {   // avant le test
  serveur = await lancerServeur();                                                // sans source : le Soleil, Vénus, la Terre et la Lune écrits en dur
});

after(async () => {   // après le test
  await serveur.arreter();                                                        // ne laisse aucun processus derrière
});

test('la scène cadre la Terre au centre de l’écran, de nuit comme de jour, console vide', { skip: sansChrome }, async () => {   // EF-101, EF-108, ENF-12, ENF-21
  const visites: [number, [number, number, number]][] = [[0, [5, 7, 13]], [12, [238, 242, 249]]];   // minuit sur le fond #05070D, midi sur le fond #EEF2F9
  for (const [heure, fond] of visites) {   // nuit, puis jour
    const vu = await observerPage(chrome, serveur.url, { fuseau: fuseauOuIlEst(heure), parcours: [{ ouvrir: '/' }, { capturer: true }] });   // écran d'ordinateur, 1280 × 720
    assert.deepEqual(vu.messages, []);                                            // rien en console, three.js compris (ENF-21)
    const centre = pixel(Buffer.from(String(vu.lus[0]), 'base64'), 640, 360);     // pixel du centre de l'écran
    const ecart = Math.hypot(...centre.map((valeur, k) => valeur - fond[k]));     // distance au fond de la page
    assert.ok(ecart > 60, `au centre, ${centre.join(', ')} : la Terre n'y est pas dessinée`);   // la Terre éclairée occupe le centre
  }
});
