import type { Color } from 'three/webgpu';                                // couleur three.js

/** Couleurs de la scène : celles des matériaux qui suivent la palette. */
export interface Teintes {
  orbites: Color;                                                         // orbites en bleu (charte p. 9)
  soleil: Color;                                                          // Soleil en or (charte p. 9)
  astres: Color;                                                          // astres sans carte : le doux de la palette
}

/** Jeton CSS de chaque teinte : la palette Orbite reste la seule source des couleurs. */
const JETONS: Record<keyof Teintes, string> = { orbites: '--color-primary', soleil: '--color-or', astres: '--color-soft' };

/** Durée suivie après un changement de thème, en millisecondes : le fondu de 600 ms, plus une marge. */
const FONDU = 700;

/** Lit les teintes en cours dans les jetons CSS, fondu compris : le navigateur les interpole pendant le changement de thème. */
export function lireTeintes(teintes: Teintes): void {
  const style = getComputedStyle(document.documentElement);               // jetons de la page
  for (const nom of Object.keys(JETONS) as (keyof Teintes)[]) {   // chaque teinte
    const valeur = style.getPropertyValue(JETONS[nom]).trim();            // « rgb(139, 174, 255) »
    if (valeur) teintes[nom].setStyle(valeur);                            // jeton absent : la teinte précédente reste
  }
}

/** Suit les changements de thème de la page ; rend de quoi savoir si un fondu est en cours, et de quoi arrêter le suivi. */
export function suivreLeTheme(): { enFondu(instant: number): boolean; arreter(): void } {
  let jusqua = 0;                                                         // fin du fondu en cours
  const observateur = new MutationObserver(() => {   // à chaque changement de thème
    jusqua = performance.now() + FONDU;                                   // les teintes seront relues pendant le fondu
  });
  observateur.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });   // attribut posé par le thème
  return {   // suivi
    enFondu: (instant) => instant < jusqua,                               // fondu en cours à cet instant
    arreter: () => observateur.disconnect(),                              // fin du suivi
  };
}
