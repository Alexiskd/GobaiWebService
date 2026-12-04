import { palette } from './palette.js';   // palette Orbite : fond de chaque thème

/** Thème de l'interface : jour ou nuit. */
export type Theme = 'jour' | 'nuit';

/** Fond de chaque thème, pour la barre du navigateur. */
export const fonds: Record<Theme, string> = { jour: palette.jour.bg, nuit: palette.nuit.bg };

/**
 * Thème de l'heure locale (cahier des charges, 6.1) : jour de 7 h à 19 h, nuit le reste du temps.
 * La fonction ne dépend de rien d'autre : le build l'écrit telle quelle dans la page (voir `amorce`).
 */
export function themeDeLHeure(heure: number): Theme {
  return heure >= 7 && heure < 19 ? 'jour' : 'nuit';   // 7 h incluse, 19 h exclue
}

/**
 * Pose un thème sur la page : l'attribut lu par les jetons CSS, et la couleur de la barre du navigateur.
 * Elle non plus ne dépend de rien d'autre, pour la même raison.
 */
export function poserLeTheme(theme: Theme, couleurs: Record<Theme, string>): void {
  document.documentElement.dataset.theme = theme;                                               // les couleurs du thème s'appliquent, en fondu
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', couleurs[theme]); // barre du navigateur à la couleur du fond
}

/**
 * Script écrit dans chaque page par le build : il pose le thème de l'heure avant le premier affichage,
 * sans attendre l'application. Sans lui, une page ouverte de jour s'afficherait d'abord en thème nuit.
 */
export function amorce(): string {
  return `(${poserLeTheme})((${themeDeLHeure})(new Date().getHours()),${JSON.stringify(fonds)})`;   // les deux fonctions ci-dessus, écrites telles quelles
}

/** Temps restant, en millisecondes, avant le prochain changement de thème. */
export function attenteDuChangement(maintenant: Date): number {
  const actuel = themeDeLHeure(maintenant.getHours());        // thème en cours
  const prochain = new Date(maintenant);                      // curseur qui avance d'heure en heure
  prochain.setMinutes(0, 0, 0);                               // début de l'heure en cours
  do {
    prochain.setHours(prochain.getHours() + 1);               // heure pleine suivante, lendemain compris
  } while (themeDeLHeure(prochain.getHours()) === actuel);    // jusqu'à l'heure où le thème change
  return prochain.getTime() - maintenant.getTime();           // délai jusqu'à cette heure
}

/** Garde la page dans le thème de l'heure locale : à l'ouverture, à 7 h, à 19 h, et à chaque retour sur l'onglet. */
export function suivreLHeure(): void {
  let minuterie = 0;                                                         // minuterie du prochain changement
  const appliquer = (): void => {   // pose le thème de l'instant et prépare le suivant
    const maintenant = new Date();                                           // heure locale de l'appareil
    poserLeTheme(themeDeLHeure(maintenant.getHours()), fonds);               // thème de cette heure
    window.clearTimeout(minuterie);                                          // une seule minuterie à la fois
    minuterie = window.setTimeout(appliquer, attenteDuChangement(maintenant)); // prochain passage, à l'heure du changement
  };
  document.addEventListener('visibilitychange', () => {   // au retour sur l'onglet ou au réveil de l'appareil
    if (!document.hidden) appliquer();                                       // l'heure a pu changer entre-temps
  });
  appliquer();                                                               // thème de l'ouverture
}
