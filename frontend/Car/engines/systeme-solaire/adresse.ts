/** Astre cadré à l'ouverture de l'accueil (EF-108). */
export const ACCUEIL = 'terre';

/**
 * Astre cadré à l'ouverture (4.1 : chaque vue a une adresse) : celui que l'adresse de la page désigne par son identifiant, « /mars »
 * pour Mars, comme dans le sitemap (ENF-63) ; la Terre pour l'accueil, une fenêtre ou une adresse inconnue (EF-108).
 */
export function astreDeLAdresse(chemin: string, ids: readonly string[]): string {
  const nom = chemin.replace(/^\/+|\/+$/g, '').toLowerCase();             // « /Mars/ » devient « mars »
  return ids.find((id) => id === nom) ?? ACCUEIL;                         // un astre du listing, ou la Terre
}
