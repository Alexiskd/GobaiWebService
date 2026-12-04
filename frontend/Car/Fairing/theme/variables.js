/**
 * Écrit les jetons CSS de la palette Orbite pour Tailwind CSS v4.
 * Le résultat devient orbite.css au build : les couleurs ne sont écrites qu'une fois, dans palette.js.
 *
 * @param {{ nuit: Record<string, string> }} palette palette lue dans palette.js
 * @returns {string} bloc `@theme` : une variable `--color-…` par couleur
 */
export function jetonsCss(palette) {
  const couleurs = Object.entries(palette.nuit).map(([nom, valeur]) => `  --color-${nom}: ${valeur};`);   // une ligne par couleur de la palette
  return ['@theme static {', '  --color-*: initial;', ...couleurs, '}', ''].join('\n');                    // « static » écrit chaque jeton même s'il n'est pas encore utilisé ; « initial » retire les couleurs de Tailwind
}
