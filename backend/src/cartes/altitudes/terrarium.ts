import type { Releve } from './tiff';                                   // altitudes lues dans le TIFF de la source

/** Côté d'une tuile d'altitudes, en pixels. */
export const COTE = 256;

/** Cadre d'une tuile de la grille géographique, deux tuiles au premier niveau, en degrés : [ouest, sud, est, nord]. */
export function cadre(z: number, x: number, y: number): [number, number, number, number] {
  const pas = 180 / 2 ** z;                                             // côté d'une tuile, en degrés
  const ouest = -180 + x * pas;                                         // bord ouest, depuis l'antiméridien
  const nord = 90 - y * pas;                                            // bord nord, depuis le pôle Nord
  return [ouest, nord - pas, ouest + pas, nord];                        // cadre de la tuile
}

/** Vrai si la tuile existe dans la grille géographique, entre les niveaux servis : 2^(z+1) colonnes et 2^z rangées. */
export function tuileValide(z: number, x: number, y: number, premier: number, dernier: number): boolean {
  const entiers = Number.isInteger(z) && Number.isInteger(x) && Number.isInteger(y);   // numéros entiers
  return entiers && z >= premier && z <= dernier && x >= 0 && x < 2 ** (z + 1) && y >= 0 && y < 2 ** z;   // dans la grille
}

/**
 * Adresse de la demande d'une tuile à un ImageServer ArcGIS : altitudes en flottants 32 bits sur 256 × 256 pixels, TIFF sans
 * compression, interpolation bilinéaire, dans la référence spatiale du service ou dans celle donnée.
 */
export function adresseExport(serveur: string, reference: string | null, z: number, x: number, y: number): string {
  const parametres = new URLSearchParams({   // paramètres d'exportImage
    bbox: cadre(z, x, y).join(','),                                     // cadre de la tuile, en degrés
    size: `${COTE},${COTE}`,                                            // une altitude par pixel
    format: 'tiff',                                                     // TIFF
    pixelType: 'F32',                                                   // flottants 32 bits
    compression: 'None',                                                // lisible sans décompression
    interpolation: 'RSP_BilinearInterpolation',                         // altitudes lissées entre les points de la source
    f: 'image',                                                         // l'image elle-même, pas sa description
  });
  if (reference) {   // service qui veut sa référence écrite
    parametres.set('bboxSR', reference);                                // référence du cadre
    parametres.set('imageSR', reference);                               // référence de l'image rendue
  }
  return `${serveur}/exportImage?${parametres.toString()}`;            // adresse complète
}

/**
 * Couleurs Terrarium d'un relevé, une altitude par pixel arrondie au mètre, que le globe lit au mètre : rouge × 256 + vert
 * − 32 768, le bleu restant à 0, ce qui allège le PNG. Une valeur hors des bornes de l'astre, absence de donnée du service, vaut 0.
 */
export function terrarium({ valeurs }: Releve, borne: number): Uint8Array {
  const rvb = new Uint8Array(valeurs.length * 3);                       // trois octets par pixel
  for (let i = 0; i < valeurs.length; i++) {   // chaque pixel
    const brute = valeurs[i];                                           // altitude donnée par la source, en m
    const metres = Number.isFinite(brute) && Math.abs(brute) <= borne ? Math.round(brute) : 0;   // au mètre ; sans donnée, au niveau zéro
    const code = metres + 32_768;                                       // de 0 à 65 535
    rvb[3 * i] = code >> 8;                                             // rouge : les 256 m
    rvb[3 * i + 1] = code & 0xff;                                       // vert : les mètres
  }
  return rvb;                                                           // couleurs prêtes pour le PNG
}
