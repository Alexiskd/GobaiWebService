/** Fondu d'un thème à l'autre : 600 ms, linéaire (charte graphique, p. 9). */
const FONDU = '600ms linear';

/**
 * Écrit les jetons CSS de la palette Orbite pour Tailwind CSS v4.
 * Le résultat devient orbite.css au build : les couleurs ne sont écrites qu'une fois, dans palette.js.
 *
 * @param {{ nuit: Record<string, string>, jour: Record<string, string>, marque: Record<string, string> }} palette palette lue dans palette.js
 * @returns {string} jetons du thème nuit, valeurs du thème jour, et fondu de l'un à l'autre
 */
export function jetonsCss(palette) {
  const ecrire = (couleurs) => Object.entries(couleurs).map(([nom, valeur]) => `  --color-${nom}: ${valeur};`);   // une ligne « --color-nom: valeur; » par couleur
  const changeantes = Object.keys(palette.jour);                                                                  // couleurs qui changent avec le thème
  const types = changeantes.map((nom) => `@property --color-${nom} { syntax: '<color>'; inherits: true; initial-value: ${palette.nuit[nom]}; }`);   // déclarées comme couleurs, pour que le navigateur sache les fondre
  const fondus = changeantes.map((nom) => `--color-${nom} ${FONDU}`).join(', ');                                  // un fondu par couleur changeante
  return [   // le fichier, ligne par ligne
    ...types,                                                         // types des couleurs changeantes
    '@theme static {',                                                // « static » écrit chaque jeton même s'il n'est pas encore utilisé
    '  --color-*: initial;',                                          // retire les couleurs de Tailwind : seule la palette existe
    ...ecrire(palette.nuit),                                          // thème nuit, le thème par défaut
    ...ecrire(palette.marque),                                        // couleurs de la marque, les mêmes dans les deux thèmes
    '}',                                                              // fin des jetons
    ":root[data-theme='jour'] {",                                     // quand la page porte le thème jour
    ...ecrire(palette.jour),                                          // ses couleurs remplacent celles de la nuit
    '}',                                                              // fin du thème jour
    ':root {',                                                        // sur toute la page
    `  transition: ${fondus};`,                                       // le changement de thème se fait en fondu
    '}',                                                              // fin du fondu
    '@media (prefers-reduced-motion: reduce) {',                      // si l'appareil demande moins d'animations
    '  :root {',                                                      // sur toute la page
    '    transition: none;',                                          // le fondu est coupé
    '  }',                                                            // fin de la règle
    '}',                                                              // fin de la condition
    '',                                                               // fin de fichier sur une ligne vide
  ].join('\n');                                                         // une règle par ligne
}
