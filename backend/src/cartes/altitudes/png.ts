import { crc32, deflateSync } from 'node:zlib';                         // compression et somme de contrôle du PNG

/** Signature d'un fichier PNG. */
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Un bloc PNG : sa longueur, son type, ses données, puis la somme de contrôle du type et des données. */
function bloc(type: string, donnees: Buffer): Buffer {
  const corps = Buffer.concat([Buffer.from(type, 'latin1'), donnees]);  // type puis données
  const entete = Buffer.alloc(4);                                       // longueur des données
  entete.writeUInt32BE(donnees.length);                                 // gros-boutiste, comme tout le PNG
  const controle = Buffer.alloc(4);                                     // somme de contrôle
  controle.writeUInt32BE(crc32(corps));                                 // CRC-32 du type et des données
  return Buffer.concat([entete, corps, controle]);                      // bloc complet
}

/**
 * Écrit une image RVB de 8 bits par couleur en PNG, sans dépendance : chaque ligne filtrée par différence avec le pixel de gauche
 * (filtre « Sub »), qui compresse bien des altitudes voisines, puis compressée par Deflate.
 */
export function ecrirePng(rvb: Uint8Array, largeur: number, hauteur: number): Buffer {
  const entete = Buffer.alloc(13);                                      // IHDR
  entete.writeUInt32BE(largeur, 0);                                     // largeur
  entete.writeUInt32BE(hauteur, 4);                                     // hauteur
  entete[8] = 8;                                                        // 8 bits par couleur
  entete[9] = 2;                                                        // RVB, sans opacité ; compression, filtres et entrelacement à 0
  const pas = largeur * 3;                                              // octets par ligne
  const lignes = Buffer.alloc((pas + 1) * hauteur);                     // chaque ligne précédée de son filtre
  for (let y = 0; y < hauteur; y++) {   // chaque ligne
    const debut = y * (pas + 1);                                        // place de la ligne filtrée
    lignes[debut] = 1;                                                  // filtre « Sub »
    for (let i = 0; i < pas; i++) lignes[debut + 1 + i] = (rvb[y * pas + i] - (i >= 3 ? rvb[y * pas + i - 3] : 0)) & 0xff;   // écart à la même couleur du pixel de gauche
  }
  return Buffer.concat([SIGNATURE, bloc('IHDR', entete), bloc('IDAT', deflateSync(lignes)), bloc('IEND', Buffer.alloc(0))]);   // fichier complet
}
