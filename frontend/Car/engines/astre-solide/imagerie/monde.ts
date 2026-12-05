import type { Couleurs } from '@contrat/cartes';                          // réglage des couleurs d'une source

/** Niveau des tuiles d'une carte du monde téléchargée : 16 × 16 tuiles, sur tous les appareils (EF-207). */
export const NIVEAU = 4;

/** Largeur de la carte téléchargée, en pixels : 16 tuiles de 256 pixels ; sa hauteur en est la moitié (équirectangulaire, 2:1). */
export const LARGEUR = 256 * 2 ** NIVEAU;

/** Poids du rouge, du vert et du bleu dans la clarté d'une couleur, ceux dont CesiumJS se sert pour désaturer. */
const POIDS = [0.2125, 0.7154, 0.0721] as const;

/**
 * Rangée de la carte Web Mercator (côté donné, en pixels) à lire pour chaque rangée d'une carte équirectangulaire de la hauteur
 * donnée : la plus proche de sa latitude ; -1 au-delà de 85,05°, où Web Mercator s'arrête et où la carte reste transparente, comme
 * le globe n'a pas d'imagerie aux pôles. Les longitudes sont les mêmes dans les deux projections : une rangée se recopie telle quelle.
 */
export function rangeesMercator(hauteur: number, cote: number): Int32Array {
  const rangees = new Int32Array(hauteur);                                // une rangée Mercator par rangée de la carte
  for (let j = 0; j < hauteur; j++) {   // de haut en bas
    const latitude = Math.PI / 2 - ((j + 0.5) * Math.PI) / hauteur;       // latitude du milieu de la rangée
    const y = ((1 - Math.log(Math.tan(Math.PI / 4 + latitude / 2)) / Math.PI) / 2) * cote - 0.5;   // place de cette latitude sur la carte Web Mercator, en pixels
    rangees[j] = y < -0.5 || y > cote - 0.5 ? -1 : Math.min(cote - 1, Math.max(0, Math.round(y)));   // la plus proche ; aucune hors de la carte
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
