/** Lit un entier strictement positif dans une variable d'environnement ; sinon rend la valeur de repli. */
export function lireEntier(texte: string | undefined, repli: number): number {
  const valeur = Number(texte);                                         // « 300 » devient 300, une variable absente devient NaN
  return Number.isInteger(valeur) && valeur > 0 ? valeur : repli;       // zéro, négatif, décimal ou texte : le repli s'applique
}
