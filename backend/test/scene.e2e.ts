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

/** Ce que le test lit dans la page : la fenêtre Informations et les repères affichés. */
interface Lecture {
  nom: string;          // astre de référence écrit dans la fenêtre
  distance: string;     // ligne de la distance
  reperes: string[];    // astres dont le repère est affiché
  chargement: string;   // affichage de l'écran de chargement : « none » une fois effacé
}

test('l’écran de chargement s’efface ; la fenêtre Informations donne la distance au centre de la Terre ; le Soleil et Vénus, hors de son périvolume, ne sont pas repérés', { skip: sansChrome }, async () => {   // EF-1503, EF-105, EF-106, EF-206
  const lire = "JSON.stringify({ nom: document.querySelector('aside .t-h4')?.textContent ?? '', distance: document.querySelector('aside .t-body2')?.textContent ?? '', reperes: [...document.querySelectorAll('[data-astre]')].filter((repere) => !repere.hidden).map((repere) => repere.dataset.astre), chargement: getComputedStyle(document.querySelector('[role=progressbar]').parentElement.parentElement).display })"; // lecture de la page
  const vu = await observerPage(chrome, serveur.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/informations' }, { lire }] });   // fenêtre ouverte dès l'arrivée
  assert.deepEqual(vu.messages, []);                                              // console vide
  const page = JSON.parse(String(vu.lus[0])) as Lecture;                          // lecture de la page
  assert.equal(page.chargement, 'none');                                          // l'écran de chargement s'est effacé à la première image (EF-1503)
  assert.equal(page.nom, 'Terre');                                                // la caméra est dans l'influence de la Terre
  const kilometres = Number(/^Distance · ([\d\s\u202f\u00a0]+) km$/.exec(page.distance)?.[1].replace(/\D/g, ''));   // « Distance · 31 449 km »
  assert.ok(kilometres > 25_000 && kilometres < 40_000, page.distance);           // la Terre cadrée à environ cinq rayons de son centre
  assert.ok(page.reperes.every((id) => id === 'lune'), page.reperes.join(', '));  // seule la Lune peut être repérée : la Terre se voit, le Soleil et Vénus sont hors de la scène
});
