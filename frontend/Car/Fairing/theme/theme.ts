import { palette } from './palette.js';   // palette Orbite : fond de chaque thème

/** Thème de l'interface : jour ou nuit. */
export type Theme = 'jour' | 'nuit';

/** Choix de l'utilisateur : un thème gardé, ou « auto » pour suivre l'heure. */
export type Choix = Theme | 'auto';

/** Les trois choix, dans l'ordre où le menu les propose. */
export const choixPossibles: readonly Choix[] = ['auto', 'jour', 'nuit'];

/** Fond de chaque thème, pour la barre du navigateur. */
export const fonds: Record<Theme, string> = { jour: palette.jour.bg, nuit: palette.nuit.bg };

/**
 * Lit le thème gardé dans le navigateur ; rien n'est gardé tant que l'utilisateur n'a pas choisi.
 * Les trois fonctions qui suivent ne dépendent de rien d'autre : le build les écrit telles quelles dans la page (voir `amorce`).
 */
export function choixGarde(): string | null {
  try {   // le stockage du navigateur peut être refusé
    return localStorage.getItem('gobai-theme');   // « jour », « nuit », ou rien
  } catch {   // stockage indisponible
    return null;                                  // aucun choix gardé : le thème suit l'heure
  }
}

/** Thème à afficher (cahier des charges, 6.1) : le choix gardé, sinon celui de l'heure locale, jour de 7 h à 19 h. */
export function themeVoulu(choix: string | null, heure: number): Theme {
  if (choix === 'jour' || choix === 'nuit') return choix;   // l'utilisateur a gardé un thème
  return heure >= 7 && heure < 19 ? 'jour' : 'nuit';         // sinon l'heure décide : 7 h incluse, 19 h exclue
}

/** Pose un thème sur la page : l'attribut lu par les jetons CSS, et la couleur de la barre du navigateur. */
export function poserLeTheme(theme: Theme, couleurs: Record<Theme, string>): void {
  document.documentElement.dataset.theme = theme;                                               // les couleurs du thème s'appliquent, en fondu
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', couleurs[theme]); // barre du navigateur à la couleur du fond
}

/**
 * Script écrit dans chaque page par le build : il pose le thème voulu avant le premier affichage,
 * sans attendre l'application. Sans lui, une page ouverte de jour s'afficherait d'abord en thème nuit.
 */
export function amorce(): string {
  return `(${poserLeTheme})((${themeVoulu})((${choixGarde})(),new Date().getHours()),${JSON.stringify(fonds)})`;   // les trois fonctions ci-dessus, écrites telles quelles
}

/** Temps restant, en millisecondes, avant le prochain changement de thème dû à l'heure. */
export function attenteDuChangement(maintenant: Date): number {
  const actuel = themeVoulu(null, maintenant.getHours());        // thème de l'heure en cours
  const prochain = new Date(maintenant);                         // curseur qui avance d'heure en heure
  prochain.setMinutes(0, 0, 0);                                  // début de l'heure en cours
  do {
    prochain.setHours(prochain.getHours() + 1);                  // heure pleine suivante, lendemain compris
  } while (themeVoulu(null, prochain.getHours()) === actuel);    // jusqu'à l'heure où le thème change
  return prochain.getTime() - maintenant.getTime();              // délai jusqu'à cette heure
}

let choix: Choix = 'auto';                 // choix de cette visite, relu au démarrage
let minuterie = 0;                         // minuterie du prochain changement dû à l'heure
const abonnes = new Set<() => void>();     // composants à prévenir quand le choix change

/** Choix en cours : auto, jour ou nuit. */
export function choixEnCours(): Choix {
  return choix;                                                              // lu par les composants à chaque rendu
}

/** Abonne un composant aux changements de choix ; rend de quoi le désabonner. */
export function sAbonnerAuChoix(abonne: () => void): () => void {
  abonnes.add(abonne);                                                        // prévenu à chaque changement
  return () => {   // désabonnement
    abonnes.delete(abonne);                                                   // le composant a quitté l'écran
  };
}

/** Pose le thème voulu en cet instant et prépare le prochain changement dû à l'heure. */
function appliquer(): void {
  const maintenant = new Date();                                              // heure locale de l'appareil
  poserLeTheme(themeVoulu(choix, maintenant.getHours()), fonds);              // choix gardé, sinon thème de cette heure
  window.clearTimeout(minuterie);                                             // une seule minuterie à la fois
  minuterie = window.setTimeout(appliquer, attenteDuChangement(maintenant));  // prochain passage à 7 h ou à 19 h
}

/** Garde la page dans le thème voulu : à l'ouverture, à 7 h, à 19 h, et à chaque retour sur l'onglet. */
export function suivreLeTheme(): void {
  const garde = choixGarde();                                                 // ce que le navigateur a gardé d'une visite précédente
  choix = garde === 'jour' || garde === 'nuit' ? garde : 'auto';              // toute autre valeur vaut « auto »
  document.addEventListener('visibilitychange', () => {   // au retour sur l'onglet ou au réveil de l'appareil
    if (!document.hidden) appliquer();                                        // l'heure a pu changer entre-temps
  });
  appliquer();                                                                // thème de l'ouverture
}

/** Change de thème à la demande de l'utilisateur, et garde son choix pour les visites suivantes. */
export function choisirTheme(nouveau: Choix): void {
  choix = nouveau;                                                            // vaut tout de suite, même si le navigateur refuse de le garder
  try {   // le stockage du navigateur peut être refusé
    if (nouveau === 'auto') localStorage.removeItem('gobai-theme');           // « auto » : plus rien à garder
    else localStorage.setItem('gobai-theme', nouveau);                        // thème gardé
  } catch {   // stockage indisponible
    // le choix vaut alors pour cette visite seulement
  }
  appliquer();                                                                // le thème change en fondu
  for (const abonne of abonnes) abonne();                                     // les menus montrent le nouveau choix
}
