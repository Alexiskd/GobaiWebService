import type { Couleurs, Grille } from '@contrat/cartes';                  // réglage des couleurs et grille d'une source

/**
 * Tuiles lues pour une carte du monde téléchargée, sur tous les appareils (EF-207) : seize de large, au niveau 4 en Web Mercator
 * (16 × 16 tuiles carrées), au niveau 3 en grille géographique (16 × 8 tuiles, deux au premier niveau).
 */
export const LECTURES: Readonly<Record<Grille, { niveau: number; rangees: number }>> = {
  'web-mercator': { niveau: 4, rangees: 16 },                             // le monde jusqu'à 85,05° de latitude
  geographique: { niveau: 3, rangees: 8 },                                // le globe entier, déjà équirectangulaire
};

/** Largeur de la carte téléchargée, en pixels : 16 tuiles de 256 pixels ; sa hauteur en est la moitié (équirectangulaire, 2:1). */
export const LARGEUR = 256 * 16;

/** Poids du rouge, du vert et du bleu dans la clarté d'une couleur, ceux dont CesiumJS se sert pour désaturer. */
const POIDS = [0.2125, 0.7154, 0.0721] as const;

/**
 * Rangée des tuiles assemblées (hauteur donnée, en pixels) à lire pour chaque rangée d'une carte équirectangulaire de la hauteur
 * donnée : la plus proche de sa latitude. En Web Mercator, -1 au-delà de 85,05°, où la projection s'arrête et où la carte reste
 * transparente, comme le globe n'a pas d'imagerie aux pôles. Les longitudes ne changent pas d'une projection à l'autre : une rangée
 * se recopie telle quelle.
 */
export function rangeesLues(grille: Grille, hauteur: number, cote: number): Int32Array {
  const rangees = new Int32Array(hauteur);                                // une rangée lue par rangée de la carte
  for (let j = 0; j < hauteur; j++) {   // de haut en bas
    const latitude = Math.PI / 2 - ((j + 0.5) * Math.PI) / hauteur;       // latitude du milieu de la rangée
    const y = grille === 'web-mercator'   // place de cette latitude sur les tuiles assemblées, en pixels
      ? ((1 - Math.log(Math.tan(Math.PI / 4 + latitude / 2)) / Math.PI) / 2) * cote - 0.5   // étirée vers les pôles
      : ((Math.PI / 2 - latitude) / Math.PI) * cote - 0.5;                // à pas égaux
    rangees[j] = y < -0.5 || y > cote - 0.5 ? -1 : Math.min(cote - 1, Math.max(0, Math.round(y)));   // la plus proche ; aucune hors des tuiles
  }
  return rangees;                                                         // rangées, de haut en bas
}

/**
 * Règle les couleurs d'une image comme CesiumJS règle celles d'une couche sur le globe (EF-304) : gamma, luminosité, contraste,
 * puis saturation, dans cet ordre. La carte téléchargée a ainsi les couleurs du globe.
 */
export function reglerCouleurs(pixels: Uint8ClampedArray, { gamma, luminosite, contraste, saturation }: Couleurs): void {
  if (gamma === 1 && luminosite === 1 && contraste === 1 && saturation === 1) return;   // réglage neutre : rien à faire
  const tons = Float32Array.from({ length: 256 }, (_, n) => (n / 255) ** (1 / gamma) * luminosite);   // gamma puis luminosité, pour chacune des 256 valeurs
  for (let p = 0; p < pixels.length; p += 4) {   // chaque pixel ; l'opacité ne change pas
    const rouge = 0.5 + (tons[pixels[p]] - 0.5) * contraste;              // rouge, écarté du gris moyen
    const vert = 0.5 + (tons[pixels[p + 1]] - 0.5) * contraste;           // vert, de même
    const bleu = 0.5 + (tons[pixels[p + 2]] - 0.5) * contraste;           // bleu, de même
    const gris = POIDS[0] * rouge + POIDS[1] * vert + POIDS[2] * bleu;    // clarté de la couleur
    pixels[p] = (gris + (rouge - gris) * saturation) * 255;               // rouge, saturé ; borné et arrondi par le tableau
    pixels[p + 1] = (gris + (vert - gris) * saturation) * 255;            // vert, de même
    pixels[p + 2] = (gris + (bleu - gris) * saturation) * 255;            // bleu, de même
  }
}

/** Nom du fichier téléchargé : « terre-imagerie.png », sans accent ni caractère spécial. */
export function nomDuFichier(astre: string, couche: string): string {
  const tranche = (texte: string): string => texte.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');   // minuscules sans accent, mots reliés par un tiret
  return `${[tranche(astre), tranche(couche)].filter(Boolean).join('-') || 'carte'}.png`;   // les deux parties non vides, « carte » à défaut
}
