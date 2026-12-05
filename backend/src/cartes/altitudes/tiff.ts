/** Relevé d'altitudes d'une tuile : une valeur par pixel, ligne après ligne, du nord au sud. */
export interface Releve {
  largeur: number;                // pixels par ligne
  hauteur: number;                // nombre de lignes
  valeurs: Float32Array;          // altitudes en mètres, telles que la source les donne
}

/** Étiquettes TIFF lues : les seules dont un TIFF de flottants sans compression a besoin. */
const ETIQUETTE = {
  largeur: 256,                   // ImageWidth
  hauteur: 257,                   // ImageLength
  bits: 258,                      // BitsPerSample
  compression: 259,               // Compression
  bandes: 273,                    // StripOffsets
  echantillons: 277,              // SamplesPerPixel
  lignesParBande: 278,            // RowsPerStrip
  largeurTuile: 322,              // TileWidth
  hauteurTuile: 323,              // TileLength
  tuiles: 324,                    // TileOffsets
  format: 339,                    // SampleFormat
} as const;                       // numéros fixés par la norme TIFF 6.0

/** Valeurs entières des entrées de la première IFD (types SHORT et LONG seulement), par étiquette. */
function entrees(vue: DataView, petit: boolean): Map<number, number[]> {
  const debut = vue.getUint32(4, petit);                                // place de la première IFD
  const nombre = vue.getUint16(debut, petit);                           // entrées de l'IFD
  const lues = new Map<number, number[]>();                             // valeurs par étiquette
  for (let k = 0; k < nombre; k++) {   // chaque entrée, de douze octets
    const entree = debut + 2 + 12 * k;                                  // place de l'entrée
    const type = vue.getUint16(entree + 2, petit);                      // 3 : SHORT, 4 : LONG
    const taille = type === 3 ? 2 : type === 4 ? 4 : 0;                 // octets par valeur
    if (!taille) continue;                                              // texte, nombres réels : inutiles ici
    const compte = vue.getUint32(entree + 4, petit);                    // nombre de valeurs
    const place = taille * compte <= 4 ? entree + 8 : vue.getUint32(entree + 8, petit);   // valeurs dans l'entrée, ou ailleurs dans le fichier
    lues.set(vue.getUint16(entree, petit), Array.from({ length: compte }, (_, i) => (taille === 2 ? vue.getUint16(place + 2 * i, petit) : vue.getUint32(place + 4 * i, petit))));   // valeurs lues
  }
  return lues;                                                          // entrées utiles
}

/**
 * Lit un TIFF classique d'une bande de flottants 32 bits sans compression, en bandes ou en tuiles, dans l'ordre d'octets du
 * fichier : la réponse d'un ImageServer ArcGIS à exportImage (format tiff, pixelType F32, compression None). Rejette tout autre TIFF.
 */
export function lireTiff(octets: Uint8Array): Releve {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);   // lecture des nombres
  const ordre = String.fromCharCode(octets[0] ?? 0, octets[1] ?? 0);    // « II » : petit-boutiste ; « MM » : gros-boutiste
  if (octets.length < 8 || (ordre !== 'II' && ordre !== 'MM')) throw new Error('TIFF : en-tête invalide');   // pas un TIFF
  const petit = ordre === 'II';                                         // ordre des octets
  if (vue.getUint16(2, petit) !== 42) throw new Error('TIFF : seul le TIFF classique est lu');   // BigTIFF exclu
  const lues = entrees(vue, petit);                                     // entrées de l'IFD
  const une = (etiquette: number, defaut: number): number => lues.get(etiquette)?.[0] ?? defaut;   // première valeur, ou la valeur par défaut du format
  const largeur = une(ETIQUETTE.largeur, 0);                            // pixels par ligne
  const hauteur = une(ETIQUETTE.hauteur, 0);                            // lignes
  const attendu = une(ETIQUETTE.bits, 1) === 32 && une(ETIQUETTE.format, 1) === 3 && une(ETIQUETTE.echantillons, 1) === 1 && une(ETIQUETTE.compression, 1) === 1;   // flottants 32 bits, une bande, sans compression
  if (!largeur || !hauteur || !attendu) throw new Error('TIFF : flottants 32 bits sans compression attendus');   // autre format
  const enTuiles = lues.has(ETIQUETTE.tuiles);                          // en tuiles, sinon en bandes
  const decalages = (enTuiles ? lues.get(ETIQUETTE.tuiles) : lues.get(ETIQUETTE.bandes)) ?? [];   // début de chaque bloc
  const largeurBloc = enTuiles ? une(ETIQUETTE.largeurTuile, largeur) : largeur;   // une bande fait toute la largeur
  const hauteurBloc = enTuiles ? une(ETIQUETTE.hauteurTuile, hauteur) : une(ETIQUETTE.lignesParBande, hauteur);   // lignes par bloc
  const colonnes = Math.ceil(largeur / largeurBloc);                    // blocs par rangée
  const valeurs = new Float32Array(largeur * hauteur);                  // altitudes, 0 là où un bloc manque
  decalages.forEach((decalage, bloc) => {   // chaque bloc, de gauche à droite puis de haut en bas
    const x0 = (bloc % colonnes) * largeurBloc;                         // première colonne du bloc
    const y0 = Math.floor(bloc / colonnes) * hauteurBloc;               // première ligne du bloc
    for (let y = 0; y < hauteurBloc && y0 + y < hauteur; y++) {   // chaque ligne du bloc dans l'image
      for (let x = 0; x < largeurBloc && x0 + x < largeur; x++) {   // chaque pixel de la ligne dans l'image ; les blocs du bord débordent
        const place = decalage + 4 * (y * largeurBloc + x);             // octets du pixel
        if (place + 4 <= octets.length) valeurs[(y0 + y) * largeur + x0 + x] = vue.getFloat32(place, petit);   // un fichier tronqué laisse 0
      }
    }
  });
  return { largeur, hauteur, valeurs };                                 // altitudes lues
}
