import assert from 'node:assert/strict';                              // assertions strictes de Node
import { after, before, test } from 'node:test';                      // lanceur de tests de Node
import { observerPage, trouverChrome, type Visite } from './chrome';  // Chrome sans écran, piloté par le test
import { lancerServeur, type Serveur } from './serveur';              // serveur compilé, démarré pour le test

/** Ce que les tests lisent dans la page ouverte. */
interface Lecture {
  theme: string;      // thème posé sur la page
  langue: string;     // langue annoncée par la page
  barre: string;      // couleur de la barre du navigateur
  fond: string;       // couleur de fond de la page
  panneau: string;    // couleur de fond du bandeau
  titre: string;      // texte du titre de la page
  date: string;       // seconde ligne du bandeau
  direct: string;     // texte du badge « En direct » s'il est affiché, vide sinon
  suite: boolean;     // la suite du nom est-elle affichée ?
  police: boolean;    // Google Sans est-elle chargée ?
  gauche: number;     // distance du bandeau au bord gauche de l'écran
  droite: number;     // distance du bandeau au bord droit de l'écran
  deborde: boolean;   // la page défile-t-elle en largeur ?
}

/** Expression évaluée dans la page : elle rend une `Lecture`. */
const LECTURE = `(() => {
  const bandeau = document.querySelector('header');                 // bandeau de titre
  const cadre = bandeau.getBoundingClientRect();                    // sa place à l'écran
  const badge = document.querySelector('h1 + span');                // badge « En direct », juste après le titre
  const suite = document.querySelector('h1 span:nth-child(3)');     // suite du nom, troisième partie du titre
  return {   // ce que le test lira
    theme: document.documentElement.dataset.theme,   // thème posé sur la page
    langue: document.documentElement.lang,   // langue annoncée par la page
    barre: document.querySelector('meta[name="theme-color"]').content,   // couleur de la barre du navigateur
    fond: getComputedStyle(document.body).backgroundColor,   // fond de la page
    panneau: getComputedStyle(bandeau).backgroundColor,   // fond du bandeau
    titre: document.querySelector('h1').textContent,   // titre, parties masquées comprises
    date: document.querySelector('time').textContent,   // date et heure
    direct: getComputedStyle(badge).visibility === 'visible' && badge.getBoundingClientRect().width > 0 ? badge.textContent : '',   // badge, seulement s'il se voit
    suite: getComputedStyle(suite).display !== 'none',   // suite du nom affichée ou non
    police: [...document.fonts].some((police) => police.family.includes('Google Sans') && police.status === 'loaded'),   // police chargée
    gauche: cadre.left,   // marge gauche du bandeau
    droite: innerWidth - cadre.right,   // marge droite du bandeau
    deborde: document.documentElement.scrollWidth > innerWidth,   // page plus large que l'écran
  };
})()`;

const chrome = trouverChrome();                                       // navigateur présent sur la machine, '' sinon
const sansChrome = chrome ? false : 'Google Chrome est absent de cette machine';   // la CI en a un ; ailleurs ces tests sont sautés
let serveur: Serveur;                                                 // site démarré comme en production

before(async () => {   // avant tous les tests
  serveur = await lancerServeur();                                    // un seul serveur pour toutes les visites
});

after(async () => {   // après tous les tests
  await serveur.arreter();                                            // ne laisse aucun processus derrière
});

/** Fuseau horaire où il est, en ce moment, l'heure demandée : la page y lit son heure locale. */
function fuseauOuIlEst(heure: number): string {
  const avance = ((heure - new Date().getUTCHours() + 36) % 24) - 12;   // écart avec l'heure universelle, de −12 à +11
  if (avance === 0) return 'Etc/GMT';                                   // heure universelle
  return `Etc/GMT${avance > 0 ? '-' : '+'}${Math.abs(avance)}`;         // le signe de ces fuseaux est inversé : « Etc/GMT-5 » a cinq heures d'avance
}

/** Ouvre l'accueil dans Chrome aux conditions données ; rend la console et ce que le test lit dans la page. */
async function visiter(conditions: Omit<Visite, 'lecture'>): Promise<{ messages: string[]; page: Lecture }> {
  const vu = await observerPage(chrome, `${serveur.url}/`, { ...conditions, lecture: LECTURE });   // visite de l'accueil
  return { messages: vu.messages, page: vu.lu as Lecture };                                       // console, et lecture de la page
}

test('de nuit : thème nuit, bandeau complet, « En direct » affiché, console vide', { skip: sansChrome }, async () => {   // charte p. 4 et 5, ENF-21
  const { messages, page } = await visiter({ fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr' });   // minuit, navigateur en français
  assert.deepEqual(messages, []);                                       // aucun message en console (ENF-21)
  assert.equal(page.theme, 'nuit');                                     // thème de l'heure (6.1)
  assert.equal(page.barre, '#05070D');                                  // barre du navigateur : fond nuit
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
});

test('de jour : thème jour, sans « En direct » ; en anglais pour un navigateur anglais', { skip: sansChrome }, async () => {   // charte p. 4 et 6, ENF-31
  const { messages, page } = await visiter({ fuseau: fuseauOuIlEst(12), langues: 'en-GB,en' });   // midi, navigateur en anglais
  assert.deepEqual(messages, []);                                       // aucun message en console (ENF-21)
  assert.equal(page.theme, 'jour');                                     // thème de l'heure (6.1)
  assert.equal(page.barre, '#EEF2F9');                                  // barre du navigateur : fond jour
  assert.equal(page.fond, 'rgb(238, 242, 249)');                        // fond #EEF2F9
  assert.equal(page.panneau, 'rgb(249, 251, 255)');                     // bandeau sur le panneau #F9FBFF
  assert.equal(page.langue, 'en');                                      // langue du navigateur
  assert.equal(page.titre, '∞ Go白ناन्टех α΄一하나א Live 3D solar system');   // le nom ne se traduit pas, le sujet oui
  assert.equal(page.direct, '');                                        // pas de badge en thème jour (charte p. 4)
  assert.match(page.date, /^\S+ \d{1,2}, \d{4} · \d{2}:\d{2}:\d{2}$/);  // « Dec 4, 2026 · 11:20:00 »
});

test('sur téléphone : bandeau sur toute la largeur, suite du nom masquée, aucun défilement horizontal', { skip: sansChrome }, async () => {   // charte p. 4 et 9, 6.1
  const { messages, page } = await visiter({ fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', ecran: { largeur: 390, hauteur: 844 } });   // écran d'iPhone 15, de nuit
  assert.deepEqual(messages, []);                                       // aucun message en console (ENF-21)
  assert.equal(page.gauche, 12);                                        // même marge à gauche
  assert.equal(page.droite, 12);                                        // et à droite : toute la largeur
  assert.equal(page.suite, false);                                      // suite du nom masquée
  assert.equal(page.direct, 'En direct');                               // le badge reste affiché de nuit
  assert.equal(page.deborde, false);                                    // aucun défilement horizontal
});
