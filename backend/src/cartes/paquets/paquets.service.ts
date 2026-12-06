import { open, type FileHandle } from 'node:fs/promises';                 // lecture des fichiers de paquets
import { join } from 'node:path';                                       // chemin d'un paquet
import { Injectable, type OnModuleDestroy } from '@nestjs/common';      // service NestJS
import { ConfigService } from '../../socle/config/config.service';      // dossier des paquets
import { cle, ENTETE, type Index, lireIndex, longueurDeLIndex } from './format';   // forme d'un paquet
import { EMBARQUES } from './paquets';                                  // sources embarquées et leur dernier niveau

/** Paquet ouvert : son fichier, son index et l'octet où commencent ses images. */
interface Ouvert {
  fichier: FileHandle;                            // fichier gardé ouvert
  index: Index;                                   // place de chaque tuile
  debut: number;                                  // octet de la première image
}

/** Tuile lue dans un paquet : ses octets et leur type. */
export interface TuileDuPaquet {
  octets: Buffer;                                 // image telle que la source l'a servie
  type: string;                                   // type MIME de l'image
}

/**
 * Paquets de tuiles hébergés dans le projet (EF-313) : chaque fichier est ouvert à sa première demande, son index lu une fois ; chaque
 * tuile est lue à sa place, sans charger le reste. Un paquet absent ou abîmé n'arrête pas le serveur : ses tuiles répondent 404.
 */
@Injectable()
export class PaquetsService implements OnModuleDestroy {   // une seule instance, partagée par la route
  readonly #ouverts = new Map<string, Promise<Ouvert | null>>();        // paquets ouverts, ou absents, par source

  constructor(private readonly config: ConfigService) {}               // dossier des paquets

  /** Tuile d'une source embarquée, lue dans son paquet ; null si le paquet ne l'a pas. */
  async tuile(source: string, z: number, x: number, y: number): Promise<TuileDuPaquet | null> {
    const dernier = EMBARQUES[source];                                  // dernier niveau embarqué
    if (dernier === undefined || z > dernier) return null;              // source ou niveau hors des paquets
    let ouverture = this.#ouverts.get(source);                          // paquet déjà ouvert, ou en cours d'ouverture
    if (!ouverture) {   // première demande pour cette source
      ouverture = this.#ouvrir(source);                                 // ouvert une seule fois, même pour des demandes simultanées
      this.#ouverts.set(source, ouverture);                             // gardé pour les suivantes
    }
    const ouvert = await ouverture;                                     // paquet prêt, ou absent
    const place = ouvert?.index.tuiles[cle(z, x, y)];                   // place de la tuile, si le paquet l'a
    if (!ouvert || !place) return null;                                 // tuile laissée à la source
    const octets = Buffer.alloc(place[1]);                              // image à lire
    await ouvert.fichier.read(octets, 0, place[1], ouvert.debut + place[0]);   // lue à sa place
    return { octets, type: ouvert.index.type };                         // image et type
  }

  /** Ouvre le paquet d'une source et lit son index ; null s'il manque ou s'il est abîmé. */
  async #ouvrir(source: string): Promise<Ouvert | null> {
    let fichier: FileHandle;                                            // fichier du paquet
    try {   // un paquet manquant laisse ses tuiles à la source
      fichier = await open(join(this.config.dossierPaquets, `${source}.paquet`), 'r');   // ouvert en lecture
    } catch {   // fichier absent
      return null;                                                      // aucune tuile servie par le site pour cette source
    }
    const entete = Buffer.alloc(ENTETE);                                // signature et longueur de l'index
    await fichier.read(entete, 0, ENTETE, 0);                           // lues au début du fichier
    const longueur = longueurDeLIndex(entete);                          // longueur de l'index
    const octets = longueur === null ? null : Buffer.alloc(longueur);   // index à lire
    if (octets && longueur) await fichier.read(octets, 0, longueur, ENTETE);   // lu juste après l'en-tête
    const index = octets && lireIndex(octets);                          // index lisible
    if (!index || longueur === null) {   // fichier abîmé ou étranger
      await fichier.close();                                            // refermé
      return null;                                                      // ses tuiles restent à la source
    }
    return { fichier, index, debut: ENTETE + longueur };                // paquet prêt
  }

  /** Arrêt du serveur : chaque paquet ouvert est refermé. */
  async onModuleDestroy(): Promise<void> {
    for (const ouverture of this.#ouverts.values()) await (await ouverture)?.fichier.close();   // fichiers rendus au système
  }
}
