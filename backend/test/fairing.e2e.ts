import assert from 'node:assert/strict';                                          // assertions strictes de Node
import { after, before, test } from 'node:test';                                  // lanceur de tests de Node
import { fuseauOuIlEst, observerPage, trouverChrome, type Geste, type Visite } from './chrome';   // Chrome sans écran, piloté par le test
import { lancerServeur, type Serveur } from './serveur';                          // serveur compilé, démarré pour le test

/** Ce que les tests lisent dans la page ouverte. */
interface Lecture {
  theme: string;       // thème posé sur la page
  langue: string;      // langue annoncée par la page
  teinte: string;      // couleur de la barre du navigateur
  fond: string;        // couleur de fond de la page
  panneau: string;     // couleur de fond du bandeau
  titre: string;       // texte du titre de la page
  date: string;        // seconde ligne du bandeau
  direct: string;      // texte du badge « En direct » s'il est affiché, vide sinon
  suite: boolean;      // la suite du nom est-elle affichée ?
  police: boolean;     // Google Sans est-elle chargée ?
  gauche: number;      // distance du bandeau au bord gauche de l'écran
  droite: number;      // distance du bandeau au bord droit de l'écran
  deborde: boolean;    // la page défile-t-elle en largeur ?
  adresse: string;     // chemin affiché par le navigateur
  outils: string[];    // boutons de la barre d'outils, vide si elle est masquée
  enfonces: string[];  // boutons de la barre montrés comme enfoncés : fenêtre ouverte, ou ombre active
  effacee: boolean;    // la barre d'outils est-elle effacée ?
  fenetre: string;     // titre de la fenêtre ouverte, vide sinon
  menu: string[];      // lignes du menu ouvert, « ✓ » après le choix en cours
  feuille: string[];   // tuiles de la feuille Menu du téléphone, « ✓ » après le choix en cours ; vide si elle est descendue
  cible: number;       // plus petit côté des boutons que l'on peut toucher, en pixels
}

/** Expression évaluée dans la page : elle rend une `Lecture`. */
const LECTURE = `(() => {
  const bandeau = document.querySelector('header');                 // bandeau de titre
  const cadre = bandeau.getBoundingClientRect();                    // sa place à l'écran
  const badge = document.querySelector('h1 + span');                // badge « En direct », juste après le titre
  const suite = document.querySelector('h1 span:nth-child(3)');     // suite du nom, troisième partie du titre
  const barre = document.querySelector('[role="toolbar"]');         // barre d'outils
  const fenetre = document.querySelector('aside');                  // fenêtre, sur le côté droit
  const affiche = (element) => getComputedStyle(element).display !== 'none';   // l'élément occupe-t-il l'écran ?
  const nom = (bouton) => bouton.textContent || bouton.getAttribute('aria-label');   // libellé d'un bouton, ou son nom s'il ne porte qu'une icône
  const coche = (ligne) => ligne.textContent + (ligne.getAttribute('aria-checked') === 'true' ? ' ✓' : '');   // libellé, suivi d'une coche si c'est le choix en cours
  const touchables = [...document.querySelectorAll('button')].filter((bouton) => bouton.getClientRects().length > 0 && !bouton.closest('[inert]'));   // boutons à l'écran et actifs
  return {   // ce que le test lira
    theme: document.documentElement.dataset.theme,   // thème posé sur la page
    langue: document.documentElement.lang,   // langue annoncée par la page
    teinte: document.querySelector('meta[name="theme-color"]').content,   // couleur de la barre du navigateur
    fond: getComputedStyle(document.body).backgroundColor,   // fond de la page
    panneau: getComputedStyle(bandeau).backgroundColor,   // fond du bandeau
    titre: document.querySelector('h1').textContent,   // titre, parties masquées comprises
    date: document.querySelector('time').textContent,   // date et heure
    direct: getComputedStyle(badge).visibility === 'visible' && badge.getBoundingClientRect().width > 0 ? badge.textContent : '',   // badge, seulement s'il se voit
    suite: affiche(suite),   // suite du nom affichée ou non
    police: [...document.fonts].some((police) => police.family.includes('Google Sans') && police.status === 'loaded'),   // police chargée
    gauche: cadre.left,   // marge gauche du bandeau
    droite: innerWidth - cadre.right,   // marge droite du bandeau
    deborde: document.documentElement.scrollWidth > innerWidth,   // page plus large que l'écran
    adresse: location.pathname,   // chemin affiché par le navigateur
    outils: affiche(barre) ? [...barre.querySelectorAll('button')].map(nom) : [],   // boutons de la barre, si elle est à l'écran
    enfonces: [...barre.querySelectorAll('[aria-pressed="true"]')].map(nom),   // boutons enfoncés : fenêtre ouverte, ou ombre active
    effacee: getComputedStyle(barre).opacity === '0',   // barre effacée ou non
    fenetre: affiche(fenetre) && getComputedStyle(fenetre).opacity === '1' ? fenetre.querySelector('h2').textContent : '',   // titre de la fenêtre, si elle se voit
    menu: [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map(coche),   // lignes du menu ouvert
    feuille: [...document.querySelectorAll('[role="dialog"] button')].map(coche),   // tuiles de la feuille Menu
    cible: Math.min(...touchables.map((bouton) => Math.min(bouton.getBoundingClientRect().width, bouton.getBoundingClientRect().height))),   // plus petite cible
  };
})()`;

/** Gestes des parcours : lire la page, et cliquer sur chaque bouton de l'interface. */
const LIRE: Geste = { lire: LECTURE };                                                       // lit l'état de la page
const ASTRES: Geste = { cliquer: '[role="toolbar"] button:nth-of-type(1)' };                 // premier bouton de la barre
const TRAJET: Geste = { cliquer: '[role="toolbar"] button:nth-of-type(2)' };                 // deuxième bouton de la barre
const OMBRE: Geste = { cliquer: '[role="toolbar"] button:nth-of-type(4)' };                  // bouton Ombre, quatrième de la barre
const MENU: Geste = { cliquer: '[role="toolbar"] button:nth-of-type(5)' };                   // bouton ⋯, dernier de la barre
const GALERIE: Geste = { cliquer: '[role="menu"] > [role="menuitem"]:nth-child(3)' };        // troisième ligne du menu
const AUTO: Geste = { cliquer: '[role="menuitemradio"]:nth-child(2)' };                      // thème : première ligne sous le titre du groupe
const JOUR: Geste = { cliquer: '[role="menuitemradio"]:nth-child(3)' };                      // thème : deuxième ligne
const FERMER: Geste = { cliquer: 'aside button' };                                           // bouton Fermer de la fenêtre
const BOUTON: Geste = { cliquer: 'main > button' };                                          // téléphone : bouton ⋯, sous le bandeau
const TUILE_OMBRE: Geste = { cliquer: '[role="dialog"] [aria-pressed]:nth-child(4)' };       // téléphone : quatrième tuile, Ombre
const TUILE_GALERIE: Geste = { cliquer: '[role="dialog"] [aria-pressed]:nth-child(7)' };     // téléphone : septième tuile, Galerie
const TUILE_JOUR: Geste = { cliquer: '[role="dialog"] [role="radio"]:nth-child(2)' };        // téléphone : deuxième tuile du thème

const chrome = trouverChrome();                                       // navigateur présent sur la machine, '' sinon
const sansChrome = chrome ? false : 'Google Chrome est absent de cette machine';   // la CI en a un ; ailleurs ces tests sont sautés
let serveur: Serveur;                                                 // site démarré comme en production

before(async () => {   // avant tous les tests
  serveur = await lancerServeur();                                    // un seul serveur pour toutes les visites
});

after(async () => {   // après tous les tests
  await serveur.arreter();                                            // ne laisse aucun processus derrière
});

/** Visite le site dans Chrome ; rend la console et chaque lecture du parcours. */
async function visiter(visite: Visite): Promise<{ messages: string[]; pages: Lecture[] }> {
  const vu = await observerPage(chrome, serveur.url, visite);           // conditions réglées, parcours joué
  return { messages: vu.messages, pages: vu.lus as Lecture[] };         // console, et lectures de la page
}

test('de nuit : thème nuit, bandeau complet, barre d’outils, console vide', { skip: sansChrome }, async () => {   // charte p. 4, 5 et 9, ENF-21
  const { messages, pages } = await visiter({ fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/' }, LIRE] });   // minuit, navigateur en français
  const [page] = pages;                                                 // une seule lecture
  assert.deepEqual(messages, []);                                       // aucun message en console (ENF-21)
  assert.equal(page.theme, 'nuit');                                     // thème de l'heure (6.1)
  assert.equal(page.teinte, '#05070D');                                 // barre du navigateur : fond nuit
  assert.equal(page.fond, 'rgb(5, 7, 13)');                             // fond #05070D
  assert.equal(page.panneau, 'rgb(10, 15, 28)');                        // bandeau sur le panneau #0A0F1C
  assert.equal(page.langue, 'fr');                                      // langue du navigateur (ENF-31)
  assert.equal(page.titre, '∞ Go白ناन्टех α΄一하나א Système solaire 3D en direct');   // nom jamais traduit, puis sujet du site (ENF-61)
  assert.equal(page.direct, 'En direct');                               // badge affiché en thème nuit (EF-107)
  assert.match(page.date, /^\d{1,2} \S+ \d{4} · \d{2}:\d{2}:\d{2}$/);   // « 4 déc. 2026 · 11:20:00 »
  assert.equal(page.police, true);                                      // Google Sans servie par le site et chargée
  assert.equal(page.gauche, 16);                                        // ordinateur : bandeau en haut à gauche
  assert.equal(page.suite, true);                                       // suite du nom affichée
  assert.equal(page.deborde, false);                                    // aucun défilement horizontal
  assert.deepEqual(page.outils, ['Astres', 'Trajet', 'Infos', 'Ombre', 'Menu']);   // barre d'outils dans l'ordre de la charte, puis le bouton ⋯
  assert.deepEqual(page.enfonces, ['Ombre']);                           // la Terre s'ouvre dans son ombre (P1)
  assert.equal(page.fenetre, '');                                       // aucune fenêtre ne s'ouvre seule (6.7)
});

test('de jour : thème jour, sans « En direct » ; en anglais pour un navigateur anglais', { skip: sansChrome }, async () => {   // charte p. 4 et 6, ENF-31
  const { messages, pages } = await visiter({ fuseau: fuseauOuIlEst(12), langues: 'en-GB,en', parcours: [{ ouvrir: '/' }, LIRE] });   // midi, navigateur en anglais
  const [page] = pages;                                                 // une seule lecture
  assert.deepEqual(messages, []);                                       // aucun message en console (ENF-21)
  assert.equal(page.theme, 'jour');                                     // thème de l'heure (6.1)
  assert.equal(page.teinte, '#EEF2F9');                                 // barre du navigateur : fond jour
  assert.equal(page.fond, 'rgb(238, 242, 249)');                        // fond #EEF2F9
  assert.equal(page.panneau, 'rgb(249, 251, 255)');                     // bandeau sur le panneau #F9FBFF
  assert.equal(page.langue, 'en');                                      // langue du navigateur
  assert.equal(page.titre, '∞ Go白ناन्टех α΄一하나א Live 3D solar system');   // le nom ne se traduit pas, le sujet oui
  assert.equal(page.direct, '');                                        // pas de badge en thème jour (charte p. 4)
  assert.match(page.date, /^\S+ \d{1,2}, \d{4} · \d{2}:\d{2}:\d{2}$/);  // « Dec 4, 2026 · 11:20:00 »
  assert.deepEqual(page.outils, ['Bodies', 'Route', 'Info', 'Shadow', 'Menu']);   // barre d'outils en anglais
});

test('les fenêtres : une adresse chacune, un bouton pour ouvrir et fermer, Échap, et la barre qui s’efface devant l’Itinéraire', { skip: sansChrome }, async () => {   // 4.1, 6.2, 6.4
  const parcours = [{ ouvrir: '/node' }, LIRE, FERMER, LIRE, ASTRES, LIRE, ASTRES, LIRE, MENU, LIRE, GALERIE, LIRE, { taper: 'Escape' } as const, LIRE, TRAJET, LIRE, FERMER, LIRE];   // huit gestes, une lecture après chacun
  const { messages, pages } = await visiter({ fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours });   // de nuit, en français
  const [arrivee, fermee, astres, refermee, menu, galerie, echap, itineraire, retour] = pages;   // les neuf lectures
  assert.deepEqual(messages, []);                                       // aucun message en console (ENF-21)
  assert.deepEqual([arrivee.fenetre, arrivee.adresse], ['Node', '/node']);   // l'adresse « /node » ouvre la fenêtre Node dès l'arrivée
  assert.deepEqual([fermee.fenetre, fermee.adresse], ['', '/']);        // le bouton Fermer la ferme, l'adresse revient à l'accueil
  assert.deepEqual([astres.fenetre, astres.adresse], ['Astres', '/astres']);   // le bouton Astres ouvre sa fenêtre
  assert.deepEqual(astres.enfonces, ['Astres', 'Ombre']);              // et reste enfoncé tant qu'elle est ouverte, à côté de l'ombre active
  assert.deepEqual([refermee.fenetre, refermee.adresse, refermee.enfonces], ['', '/', ['Ombre']]);   // le même bouton la referme
  assert.deepEqual(menu.menu, ['Données', 'Node', 'Galerie', 'Auto ✓', 'Jour', 'Nuit']);   // menu ⋯ : trois fenêtres, puis le thème
  assert.deepEqual([galerie.fenetre, galerie.adresse], ['Galerie', '/galerie']);   // une ligne du menu ouvre sa fenêtre
  assert.deepEqual(galerie.menu, []);                                   // et le menu se referme
  assert.deepEqual([echap.fenetre, echap.adresse], ['', '/']);          // Échap ferme la fenêtre
  assert.deepEqual([itineraire.fenetre, itineraire.adresse], ['Itinéraire', '/itineraire']);   // le bouton Trajet ouvre l'Itinéraire
  assert.equal(itineraire.effacee, true);                               // la barre d'outils s'efface tant qu'il est ouvert (6.2)
  assert.equal(retour.effacee, false);                                  // elle revient à sa fermeture
});

test('le bouton Ombre retire l’ombre des astres, puis la rend, sans toucher au thème ni à l’adresse', { skip: sansChrome }, async () => {   // 6.5 ; P1
  const { messages, pages } = await visiter({ fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/' }, LIRE, OMBRE, LIRE, OMBRE, LIRE] });   // deux appuis
  const [ouverture, retiree, rendue] = pages;                           // les trois lectures
  assert.deepEqual(messages, []);                                       // aucun message en console (ENF-21)
  assert.deepEqual(ouverture.enfonces, ['Ombre']);                      // enfoncé à l'ouverture : la Terre est dans son ombre (P1)
  assert.deepEqual(retiree.enfonces, []);                               // premier appui : l'ombre est retirée
  assert.deepEqual([retiree.theme, retiree.adresse, retiree.fenetre], ['nuit', '/', '']);   // le thème reste celui de l'heure ; ni adresse ni fenêtre
  assert.deepEqual(rendue.enfonces, ['Ombre']);                         // second appui : l'ombre revient
});

test('le thème choisi dans le menu est gardé d’une visite à l’autre', { skip: sansChrome }, async () => {   // 6.1
  const parcours = [{ ouvrir: '/' }, LIRE, MENU, JOUR, LIRE, { ouvrir: '/' }, LIRE, MENU, AUTO, LIRE, { ouvrir: '/' }, LIRE];   // choisir Jour, recharger, revenir à Auto, recharger
  const { messages, pages } = await visiter({ fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours });   // à minuit : sans choix, c'est la nuit
  const [nuit, choisi, garde, auto, rendu] = pages;                     // les cinq lectures
  assert.deepEqual(messages, []);                                       // aucun message en console (ENF-21)
  assert.equal(nuit.theme, 'nuit');                                     // sans choix gardé, le thème de l'heure
  assert.equal(choisi.theme, 'jour');                                   // « Jour » choisi : le thème change aussitôt
  assert.deepEqual(choisi.menu.slice(3), ['Auto', 'Jour ✓', 'Nuit']);   // le menu reste ouvert, la coche a suivi
  assert.deepEqual([garde.theme, garde.teinte, garde.fond], ['jour', '#EEF2F9', 'rgb(238, 242, 249)']);   // après rechargement, le jour est gardé
  assert.equal(garde.direct, '');                                       // et « En direct » reste masqué, comme en thème jour
  assert.equal(auto.theme, 'nuit');                                     // retour à « Auto » : l'heure décide de nouveau
  assert.deepEqual([rendu.theme, rendu.teinte], ['nuit', '#05070D']);   // après rechargement aussi
});

test('sur téléphone : bandeau sur toute la largeur, bouton ⋯, feuille Menu en tuiles, fenêtre en bas, cibles de 44 px', { skip: sansChrome }, async () => {   // charte p. 4 et 9, 6.3, ENF-33
  const parcours = [{ ouvrir: '/' }, LIRE, BOUTON, LIRE, TUILE_GALERIE, LIRE, BOUTON, TUILE_JOUR, LIRE, TUILE_OMBRE, LIRE];   // monter la feuille, ouvrir la Galerie, choisir le thème jour, puis retirer l'ombre
  const { messages, pages } = await visiter({ fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', ecran: { largeur: 390, hauteur: 844 }, parcours });   // écran d'iPhone 15, de nuit
  const [accueil, feuille, galerie, jour, sansOmbre] = pages;           // les cinq lectures
  assert.deepEqual(messages, []);                                       // aucun message en console (ENF-21)
  assert.deepEqual([accueil.gauche, accueil.droite], [12, 12]);         // bandeau sur toute la largeur, mêmes marges des deux côtés
  assert.equal(accueil.suite, false);                                   // suite du nom masquée
  assert.equal(accueil.direct, 'En direct');                            // le badge reste affiché de nuit
  assert.deepEqual(accueil.outils, []);                                 // la barre d'outils de l'ordinateur n'est pas affichée
  assert.deepEqual([accueil.fenetre, accueil.feuille.length], ['', 0]); // rien ne s'ouvre seul (6.7)
  assert.equal(accueil.deborde, false);                                 // aucun défilement horizontal
  assert.deepEqual(feuille.feuille, ['Astres', 'Trajet', 'Infos', 'Ombre', 'Données', 'Node', 'Galerie', 'Auto ✓', 'Jour', 'Nuit']);   // feuille Menu : les tuiles dans l'ordre du dessin, puis le thème
  assert.deepEqual([galerie.fenetre, galerie.adresse], ['Galerie', '/galerie']);   // une tuile ouvre sa fenêtre
  assert.deepEqual(galerie.feuille, []);                                // et la feuille redescend
  assert.equal(jour.theme, 'jour');                                     // le thème se choisit aussi au doigt
  assert.deepEqual(jour.feuille.slice(7), ['Auto', 'Jour ✓', 'Nuit']);  // la feuille reste montée, la coche a suivi
  assert.deepEqual([jour.enfonces, sansOmbre.enfonces], [['Ombre'], []]);   // la tuile Ombre retire l'ombre, comme le bouton de la barre
  assert.deepEqual([sansOmbre.feuille.length, sansOmbre.theme], [10, 'jour']);   // la tuile Ombre laisse la feuille montée, et le thème en place
  for (const page of pages) {   // à chaque étape
    assert.ok(page.cible >= 44, `cible de ${page.cible} px`);           // chaque bouton que l'on peut toucher fait au moins 44 px (charte p. 9, ENF-33)
  }
});
