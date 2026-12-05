/** Écrit un TIFF de flottants sans compression : en bandes d'une ligne, ou en tuiles carrées du côté donné, dans l'ordre d'octets voulu. */
export function tiffDEssai(largeur: number, hauteur: number, valeur: (x: number, y: number) => number, { tuile = 0, petit = true } = {}): Uint8Array {
  const blocL = tuile || largeur;                                        // largeur d'un bloc
  const blocH = tuile || 1;                                              // hauteur d'un bloc
  const colonnes = Math.ceil(largeur / blocL);                           // blocs par rangée
  const blocs = colonnes * Math.ceil(hauteur / blocH);                   // nombre de blocs
  const entrees: [number, number, number[]][] = [   // étiquette, type, valeurs
    [256, 4, [largeur]], [257, 4, [hauteur]], [258, 3, [32]], [259, 3, [1]], [277, 3, [1]], [339, 3, [3]],   // dimensions et format
    ...(tuile ? [[322, 3, [tuile]], [323, 3, [tuile]], [324, 4, []]] as [number, number, number[]][] : [[273, 4, []], [278, 4, [1]]] as [number, number, number[]][]),   // place des blocs, remplie plus bas
  ];
  const ifd = 8;                                                         // IFD juste après l'en-tête
  const decalages = ifd + 2 + 12 * entrees.length + 4;                   // liste des débuts de blocs, après l'IFD
  const donnees = decalages + 4 * blocs;                                 // blocs, après la liste
  const taille = donnees + blocs * blocL * blocH * 4;                    // fichier entier
  const vue = new DataView(new ArrayBuffer(taille));                     // fichier écrit
  vue.setUint8(0, petit ? 0x49 : 0x4d);                                  // « I » ou « M »
  vue.setUint8(1, petit ? 0x49 : 0x4d);                                  // de même
  vue.setUint16(2, 42, petit);                                           // TIFF classique
  vue.setUint32(4, ifd, petit);                                          // place de l'IFD
  vue.setUint16(ifd, entrees.length, petit);                             // nombre d'entrées
  entrees.forEach(([etiquette, type, valeurs], k) => {   // chaque entrée
    const place = ifd + 2 + 12 * k;                                      // place de l'entrée
    vue.setUint16(place, etiquette, petit);                              // étiquette
    vue.setUint16(place + 2, type, petit);                               // type
    const liste = etiquette === 273 || etiquette === 324;                // débuts des blocs
    vue.setUint32(place + 4, liste ? blocs : 1, petit);                  // nombre de valeurs
    if (liste) vue.setUint32(place + 8, blocs === 1 ? donnees : decalages, petit);   // la valeur, ou la place de la liste
    else if (type === 3) vue.setUint16(place + 8, valeurs[0], petit);    // SHORT
    else vue.setUint32(place + 8, valeurs[0], petit);                    // LONG
  });
  for (let b = 0; b < blocs; b++) {   // chaque bloc
    vue.setUint32(decalages + 4 * b, donnees + b * blocL * blocH * 4, petit);   // son début
    const x0 = (b % colonnes) * blocL;                                   // sa première colonne
    const y0 = Math.floor(b / colonnes) * blocH;                         // sa première ligne
    for (let y = 0; y < blocH; y++) for (let x = 0; x < blocL; x++) vue.setFloat32(donnees + (b * blocL * blocH + y * blocL + x) * 4, x0 + x < largeur && y0 + y < hauteur ? valeur(x0 + x, y0 + y) : -1, petit);   // pixels, le débord du bord à -1
  }
  return new Uint8Array(vue.buffer);                                     // fichier prêt
}
