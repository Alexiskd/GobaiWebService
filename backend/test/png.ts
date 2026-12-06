import { crc32, deflateSync, inflateSync } from 'node:zlib';   // compression et décompression des données d'image, somme de contrôle

/** Prédicteur de Paeth du format PNG : la valeur voisine la plus proche de a + b − c. */
function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;                                       // estimation
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];   // écart à chaque voisin
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;        // voisin le plus proche, dans l'ordre de la norme
}

/** Couleur (rouge, vert, bleu) d'un pixel d'une image PNG de 8 bits par canal, en RVB ou RVBA, non entrelacée : celles de Chrome. */
export function pixel(png: Buffer, x: number, y: number): [number, number, number] {
  const largeur = png.readUInt32BE(16);                      // en-tête IHDR, juste après la signature de 8 octets
  const canaux = png[25] === 6 ? 4 : 3;                      // type de couleur 6 : RVBA ; 2 : RVB
  const morceaux: Buffer[] = [];                             // données compressées, en un ou plusieurs blocs IDAT
  for (let place = 8; place < png.length; ) {   // chaque bloc du fichier
    const taille = png.readUInt32BE(place);                  // longueur des données du bloc
    if (png.toString('latin1', place + 4, place + 8) === 'IDAT') morceaux.push(png.subarray(place + 8, place + 8 + taille)); // données d'image
    place += taille + 12;                                    // longueur, type, données et somme de contrôle
  }
  const brut = inflateSync(Buffer.concat(morceaux));         // lignes filtrées, chacune précédée de son filtre
  const ligne = largeur * canaux;                            // octets d'une ligne
  let precedente = Buffer.alloc(ligne);                      // la ligne au-dessus de la première est nulle
  for (let rang = 0; rang <= y; rang += 1) {   // les lignes jusqu'à celle du pixel : chacune dépend de la précédente
    const filtre = brut[rang * (ligne + 1)];                 // filtre de la ligne
    const courante = Buffer.from(brut.subarray(rang * (ligne + 1) + 1, (rang + 1) * (ligne + 1)));   // octets filtrés
    for (let i = 0; i < ligne; i += 1) {   // chaque octet
      const a = i >= canaux ? courante[i - canaux] : 0;      // voisin de gauche, déjà décodé
      const b = precedente[i];                               // voisin du dessus
      const c = i >= canaux ? precedente[i - canaux] : 0;    // voisin en haut à gauche
      const estimation = [0, a, b, (a + b) >> 1, paeth(a, b, c)][filtre];   // aucun, gauche, haut, moyenne, Paeth
      courante[i] = (courante[i] + estimation) & 0xff;       // octet décodé
    }
    precedente = courante;                                   // repère de la ligne suivante
  }
  const debut = x * canaux;                                  // place du pixel dans sa ligne
  return [precedente[debut], precedente[debut + 1], precedente[debut + 2]];   // rouge, vert, bleu
}

/** Couleur médiane, canal par canal, de 5 × 5 pixels espacés d'un pas autour d'un point : un trait fin posé sur l'image n'y change rien. */
export function medianeAutour(png: Buffer, x: number, y: number, pas = 6): [number, number, number] {
  const lus: [number, number, number][] = [];                 // pixels lus
  for (let i = -2; i <= 2; i += 1) for (let j = -2; j <= 2; j += 1) lus.push(pixel(png, x + i * pas, y + j * pas));   // grille autour du point
  return [0, 1, 2].map((canal) => lus.map((couleur) => couleur[canal]).sort((a, b) => a - b)[12]) as [number, number, number];   // valeur du milieu de chaque canal
}

/** Bloc d'un fichier PNG : longueur, type, données, puis somme de contrôle du type et des données. */
function bloc(type: string, donnees: Buffer): Buffer {
  const corps = Buffer.concat([Buffer.from(type, 'latin1'), donnees]);   // type et données, couverts par la somme
  const longueur = Buffer.alloc(4);                          // longueur des données seules
  longueur.writeUInt32BE(donnees.length);                    // écrite en tête du bloc
  const somme = Buffer.alloc(4);                             // somme de contrôle CRC-32
  somme.writeUInt32BE(crc32(corps));                         // écrite en fin de bloc
  return Buffer.concat([longueur, corps, somme]);            // bloc complet
}

/** Couleur de la tuile servie à la place de toute source extérieure : un vert franc, que rien d'autre ne dessine. */
export const TUILE: [number, number, number] = [40, 200, 90];

/** Image PNG carrée d'une seule couleur (rouge, vert, bleu) : la tuile servie à la place de toute source extérieure pendant les tests. */
export function pngUni([rouge, vert, bleu]: [number, number, number], cote = 256): Buffer {
  const ligne = Buffer.alloc(1 + cote * 3);                  // filtre nul, puis les pixels d'une ligne
  for (let x = 0; x < cote; x += 1) ligne.set([rouge, vert, bleu], 1 + x * 3);   // chaque pixel de la ligne
  const entete = Buffer.alloc(13);                           // en-tête IHDR
  entete.writeUInt32BE(cote, 0);                             // largeur
  entete.writeUInt32BE(cote, 4);                             // hauteur
  entete.set([8, 2], 8);                                     // 8 bits par canal, couleurs RVB ; compression, filtre et entrelacement nuls
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);   // signature de tout fichier PNG
  return Buffer.concat([signature, bloc('IHDR', entete), bloc('IDAT', deflateSync(Buffer.concat(Array.from({ length: cote }, () => ligne)))), bloc('IEND', Buffer.alloc(0))]); // fichier complet
}
