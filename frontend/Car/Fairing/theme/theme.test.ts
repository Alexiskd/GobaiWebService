import assert from 'node:assert/strict';                                      // assertions strictes de Node
import { readFileSync } from 'node:fs';                                       // lecture du manifeste
import { test } from 'node:test';                                             // lanceur de tests de Node
import { runInNewContext } from 'node:vm';                                    // exécution d'un script hors de ce fichier
import { palette } from './palette.js';                                       // palette Orbite
import { amorce, attenteDuChangement, choisirTheme, choixEnCours, sAbonnerAuChoix, themeVoulu } from './theme.ts';   // thème voulu et choix de l'utilisateur
import { jetonsCss } from './variables.js';                                   // traduction en jetons CSS

/** Rouge, vert et bleu d'une couleur #RRGGBB, entre 0 et 255. */
function canaux(couleur: string): number[] {
  return [1, 3, 5].map((debut) => Number.parseInt(couleur.slice(debut, debut + 2), 16));   // deux chiffres hexadécimaux par canal
}

/** Luminance relative d'une couleur, selon la formule des règles d'accessibilité (WCAG). */
function luminance(couleur: number[]): number {
  const lineaires = couleur.map((canal) => (canal / 255 <= 0.03928 ? canal / 255 / 12.92 : ((canal / 255 + 0.055) / 1.055) ** 2.4)); // correction gamma
  return 0.2126 * lineaires[0] + 0.7152 * lineaires[1] + 0.0722 * lineaires[2];                                                      // poids de chaque canal pour l'œil
}

/** Contraste entre deux couleurs, de 1 (aucun) à 21 (noir sur blanc). */
function contraste(texte: number[], fond: number[]): number {
  const [claire, sombre] = [luminance(texte), luminance(fond)].sort((a, b) => b - a);   // la plus claire d'abord
  return (claire + 0.05) / (sombre + 0.05);                                             // rapport défini par les règles d'accessibilité
}

/** Couleur obtenue en posant un voile d'une couleur sur un fond : `part` vaut 0,12 pour un voile à 12 %. */
function voile(couleur: number[], fond: number[], part: number): number[] {
  return fond.map((canal, rang) => canal + (couleur[rang] - canal) * part);             // mélange canal par canal
}

/** Fausse page : juste ce que le script de thème touche. */
function faussePage() {
  const barre = { content: '' };                                                        // balise « theme-color »
  const racine = { dataset: {} as Record<string, string> };                             // balise <html>
  const document = {   // document réduit à deux accès
    documentElement: racine,                                                            // là où le thème se pose
    querySelector: () => ({ setAttribute: (_nom: string, valeur: string) => { barre.content = valeur; } }),   // là où la couleur de la barre se pose
  };
  return { barre, racine, document };                                                   // la page, et de quoi lire ce qui y a été posé
}

test('chaque couleur de la palette devient un jeton CSS', () => {   // jetons CSS
  const css = jetonsCss(palette);                                                       // fichier écrit au build
  for (const [nom, valeur] of Object.entries({ ...palette.nuit, ...palette.marque })) {   // thème par défaut et couleurs de la marque
    assert.ok(css.includes(`  --color-${nom}: ${valeur};`), `jeton ${nom}`);            // le jeton porte la valeur de la palette
  }
  assert.ok(css.includes('--color-*: initial;'));                                       // aucune couleur hors palette
});

test('le thème jour remplace les couleurs qui changent, en fondu de 600 ms', () => {   // charte p. 6 et 9, ENF-22
  const css = jetonsCss(palette);                                                       // fichier écrit au build
  const jour = css.slice(css.indexOf(":root[data-theme='jour']"));                      // règles du thème jour
  for (const [nom, valeur] of Object.entries(palette.jour)) {   // chaque couleur du thème jour
    assert.ok(nom in palette.nuit, `${nom} existe la nuit`);                            // elle remplace une couleur de la nuit
    assert.ok(jour.includes(`  --color-${nom}: ${valeur};`), `jeton ${nom} du jour`);   // valeur du jour
    assert.ok(css.includes(`@property --color-${nom} { syntax: '<color>';`), `type de ${nom}`);   // déclarée comme couleur, donc fondue par le navigateur
    assert.ok(css.includes(`--color-${nom} 600ms linear`), `fondu de ${nom}`);          // 600 ms, linéaire
  }
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));                   // fondu coupé si l'appareil le demande
});

test('le texte tient au moins 4,5 : 1 sur son panneau, dans les deux thèmes', () => {   // accessibilité (ENF-32, charte p. 9)
  for (const theme of [palette.nuit, palette.jour]) {   // nuit, puis jour
    assert.ok(contraste(canaux(theme.ink), canaux(theme.panel)) >= 4.5);                // encre sur panneau
    assert.ok(contraste(canaux(theme.soft), canaux(theme.panel)) >= 4.5);               // texte secondaire sur panneau
  }
  assert.ok(contraste(canaux(palette.nuit['on-primary']), canaux(palette.nuit.primary)) >= 4.5);   // texte posé sur le bleu, la nuit
  assert.ok(contraste(canaux(palette.jour['on-primary']), canaux(palette.jour.primary)) >= 4.5);   // et le jour
  const rouge = canaux(palette.marque.live);                                            // rouge du badge « En direct »
  assert.ok(contraste(rouge, voile(rouge, canaux(palette.nuit.panel), 0.12)) >= 4.5);   // sur son fond : le rouge à 12 % sur le bandeau de nuit
});

test('sans choix gardé, le thème suit l’heure locale : jour de 7 h à 19 h', () => {   // 6.1
  assert.deepEqual([0, 6, 19, 23].map((heure) => themeVoulu(null, heure)), ['nuit', 'nuit', 'nuit', 'nuit']);   // avant 7 h et à partir de 19 h
  assert.deepEqual([7, 12, 18].map((heure) => themeVoulu(null, heure)), ['jour', 'jour', 'jour']);              // de 7 h à 18 h 59
  assert.equal(themeVoulu('auto', 12), 'jour');                                         // toute valeur qui n'est pas un thème laisse l'heure décider
});

test('un thème gardé l’emporte sur l’heure', () => {   // 6.1 : « tant que l'utilisateur n'a pas gardé un choix »
  assert.equal(themeVoulu('nuit', 12), 'nuit');                                         // nuit gardée, en plein jour
  assert.equal(themeVoulu('jour', 0), 'jour');                                          // jour gardé, en pleine nuit
});

test('le prochain changement de thème tombe à 7 h ou à 19 h', () => {   // minuterie du thème
  const HEURE = 3_600_000;                                                              // une heure en millisecondes
  assert.equal(attenteDuChangement(new Date(2026, 11, 4, 6, 59, 30)), 30_000);          // 6 h 59 min 30 s : jour dans trente secondes
  assert.equal(attenteDuChangement(new Date(2026, 11, 4, 7, 0, 0)), 12 * HEURE);        // 7 h : nuit dans douze heures
  assert.equal(attenteDuChangement(new Date(2026, 11, 4, 18, 0, 0)), HEURE);            // 18 h : nuit dans une heure
  assert.equal(attenteDuChangement(new Date(2026, 11, 4, 23, 30, 0)), 7.5 * HEURE);     // 23 h 30 : jour le lendemain à 7 h
});

test('le script écrit dans la page pose le thème voulu et la couleur de la barre', () => {   // thème posé avant le premier affichage
  const refus = (): never => {   // navigateur qui refuse son stockage
    throw new Error('stockage refusé');                                                 // comme en navigation privée stricte
  };
  const essais = [   // heure, thème gardé, thème attendu
    { heure: 12, garde: null, attendu: 'jour' },                                        // midi, rien de gardé
    { heure: 0, garde: null, attendu: 'nuit' },                                         // minuit, rien de gardé
    { heure: 12, garde: 'nuit', attendu: 'nuit' },                                      // midi, nuit gardée
    { heure: 12, garde: refus, attendu: 'jour' },                                       // midi, stockage refusé : l'heure décide
  ] as const;
  for (const { heure, garde, attendu } of essais) {   // chaque essai
    const page = faussePage();                                                          // page vierge
    const Horloge = class { getHours() { return heure; } };                             // horloge arrêtée à l'heure de l'essai
    const localStorage = { getItem: typeof garde === 'function' ? garde : () => garde };   // stockage du navigateur
    runInNewContext(amorce(), { document: page.document, Date: Horloge, localStorage });   // le script s'exécute seul, comme dans la page
    assert.equal(page.racine.dataset.theme, attendu);                                   // thème voulu
    assert.equal(page.barre.content, palette[attendu].bg);                              // barre du navigateur à la couleur du fond
  }
});

test('un thème choisi vaut tout de suite, est gardé par le navigateur, et les menus sont prévenus', () => {   // 6.1
  const garde = new Map<string, string>();                                              // faux stockage du navigateur
  const page = faussePage();                                                            // page vierge
  const stockage = {   // les trois accès que le thème utilise
    getItem: (cle: string) => garde.get(cle) ?? null,                                   // lecture
    setItem: (cle: string, valeur: string) => garde.set(cle, valeur),                   // écriture
    removeItem: (cle: string) => garde.delete(cle),                                     // effacement
  };
  const fenetre = { setTimeout: () => 0, clearTimeout: () => undefined };               // fausses minuteries : rien ne reste en attente après le test
  for (const [nom, valeur] of Object.entries({ document: page.document, window: fenetre, localStorage: stockage })) {   // faux navigateur
    Object.defineProperty(globalThis, nom, { value: valeur, configurable: true });      // posé là où le code le cherche
  }
  let annonces = 0;                                                                     // nombre de fois où les menus ont été prévenus
  const desabonner = sAbonnerAuChoix(() => {   // un menu abonné
    annonces += 1;                                                                      // compte chaque annonce
  });
  choisirTheme('jour');                                                                 // l'utilisateur choisit « Jour »
  assert.deepEqual([choixEnCours(), garde.get('gobai-theme'), page.racine.dataset.theme, annonces], ['jour', 'jour', 'jour', 1]);   // choisi, gardé, posé, annoncé
  choisirTheme('auto');                                                                 // puis revient à « Auto »
  assert.deepEqual([choixEnCours(), garde.has('gobai-theme'), annonces], ['auto', false, 2]);   // plus rien de gardé : l'heure décide de nouveau
  desabonner();                                                                         // le menu quitte l'écran
  choisirTheme('nuit');                                                                 // nouveau choix
  assert.equal(annonces, 2);                                                            // il n'est plus prévenu
});

test('le manifeste reprend le fond de la palette', () => {   // une seule valeur de fond (charte p. 10)
  const fichier = new URL('../../../public/manifest.webmanifest', import.meta.url);     // manifeste servi tel quel
  const manifeste = JSON.parse(readFileSync(fichier, 'utf8')) as { background_color: string; theme_color: string }; // couleurs déclarées
  assert.equal(manifeste.background_color, palette.nuit.bg);                            // fond de lancement
  assert.equal(manifeste.theme_color, palette.nuit.bg);                                 // couleur de la barre du système
});
