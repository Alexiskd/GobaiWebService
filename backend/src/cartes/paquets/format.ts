/** Signature qui ouvre un fichier de paquet. */
const SIGNATURE = Buffer.from('GOBAIPQ1', 'ascii');

/** Taille de l'en-tête fixe : la signature, puis la longueur de l'index, en octets. */
export const ENTETE = SIGNATURE.length + 4;

/** Index d'un paquet : le type de ses images, et la place de chaque tuile après l'index. */
export interface Index {
  type: string;                                   // type MIME des images : « image/jpeg » ou « image/png »
  tuiles: Record<string, [number, number]>;       // « z/x/y » → début et longueur de l'image, en octets après l'index
}

/** Clé d'une tuile dans l'index. */
export function cle(z: number, x: number, y: number): string {
  return `${z}/${x}/${y}`;                                              // niveau, colonne, rangée
}

/**
 * Écrit un paquet (EF-313) : la signature, la longueur de l'index, l'index en JSON, puis les images bout à bout. Un seul fichier par
 * source : le dépôt garde un fichier, et non des milliers, et le serveur lit chaque tuile à sa place, sans charger le reste.
 */
export function ecrirePaquet(type: string, tuiles: ReadonlyMap<string, Buffer>): Buffer {
  const places: Record<string, [number, number]> = {};                  // place de chaque image
  let debut = 0;                                                        // octet où commence l'image suivante
  for (const [nom, octets] of tuiles) {   // chaque tuile, dans l'ordre donné
    places[nom] = [debut, octets.length];                               // sa place
    debut += octets.length;                                             // la suivante après elle
  }
  const index = Buffer.from(JSON.stringify({ type, tuiles: places } satisfies Index), 'utf8');   // index en JSON
  const longueur = Buffer.alloc(4);                                     // longueur de l'index
  longueur.writeUInt32LE(index.length);                                 // sur quatre octets
  return Buffer.concat([SIGNATURE, longueur, index, ...tuiles.values()]);   // le fichier entier
}

/** Longueur de l'index d'un paquet, lue sur son en-tête fixe ; null si ce n'est pas un paquet. */
export function longueurDeLIndex(entete: Buffer): number | null {
  if (entete.length < ENTETE || !entete.subarray(0, SIGNATURE.length).equals(SIGNATURE)) return null;   // autre chose qu'un paquet
  return entete.readUInt32LE(SIGNATURE.length);                         // longueur annoncée
}

/** Index d'un paquet, lu sur ses octets ; null s'il est illisible. */
export function lireIndex(octets: Buffer): Index | null {
  try {   // un index abîmé ne doit pas arrêter le serveur
    const index = JSON.parse(octets.toString('utf8')) as Index;         // index en JSON
    return typeof index.type === 'string' && index.tuiles && typeof index.tuiles === 'object' ? index : null;   // forme attendue
  } catch {   // JSON illisible
    return null;                                                        // paquet ignoré
  }
}
