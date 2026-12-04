import { inflateSync } from 'node:zlib';                    // décompression des données d'image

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
