import type { Base } from './base';                                      // tuiles gardées dans BP
import { ecrirePng } from './png';                                      // écriture du PNG
import { sourcesDAltitudes } from './sources';                          // ImageServer de chaque astre
import { adresseExport, COTE, terrarium, tuileValide } from './terrarium';   // grille et couleurs Terrarium
import { lireTiff } from './tiff';                                      // lecture des altitudes reçues

/** Poids des tuiles gardées en mémoire, au plus : 64 Mo, les plus récemment servies. */
const MEMOIRE = 64 * 1024 * 1024;

/** Téléchargements simultanés du préchargement : NASA Trek est un service public, sollicité avec mesure. */
const SIMULTANES = 2;

/** Délai accordé à NASA Trek pour une tuile, en millisecondes : LOLA en demande parfois plus de vingt secondes. */
const DELAI = 60_000;

/** Télécharge les octets d'une adresse ; rejette si la source ne répond pas à temps, ou répond par une erreur. */
export type Telecharger = (adresse: string) => Promise<Uint8Array>;

/** Téléchargement par le réseau, borné par le délai. */
export async function telechargerOctets(adresse: string): Promise<Uint8Array> {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(DELAI) });   // abandon au bout du délai
  if (!reponse.ok) throw new Error(`${reponse.status} ${adresse}`);    // erreur HTTP : source indisponible
  return new Uint8Array(await reponse.arrayBuffer());                   // corps de la réponse
}

/** Une erreur de BP n'arrête rien : la tuile reste à faire, ou à garder, une autre fois. */
function ignorer(): void {}

/**
 * Tuiles de relief Terrarium des astres de NASA Trek (EF-403) : cherchées en mémoire, puis dans BP, puis faites chez leur source
 * et gardées dans les deux ; une tuile demandée deux fois à la fois n'est faite qu'une fois.
 */
export class TuilesDeRelief {
  readonly #memoire = new Map<string, Buffer>();                        // tuiles servies, de la plus ancienne à la plus récente
  #octets = 0;                                                          // poids de la mémoire
  readonly #enCours = new Map<string, Promise<Buffer | null>>();        // tuiles en route
  #arrete = false;                                                      // vrai quand le serveur s'arrête : le préchargement cesse

  constructor(private readonly base: Base | null, private readonly telecharger: Telecharger) {}   // BP, ou rien, et le réseau

  /** Tuile PNG d'un astre ; null si l'astre ou la tuile n'existe pas ; rejette si la source ne répond pas. */
  tuile(astre: string, z: number, x: number, y: number): Promise<Buffer | null> {
    const source = sourcesDAltitudes[astre];                            // source de l'astre
    if (!source || !tuileValide(z, x, y, source.premier, source.dernier)) return Promise.resolve(null);   // hors de la grille servie
    const cle = `${astre}/${z}/${x}/${y}`;                              // nom de la tuile
    const gardee = this.#memoire.get(cle);                              // déjà servie ?
    if (gardee) {   // en mémoire
      this.#memoire.delete(cle);                                        // retirée…
      this.#memoire.set(cle, gardee);                                   // …puis remise à la fin : la plus récente
      return Promise.resolve(gardee);                                   // aussitôt
    }
    const enRoute = this.#enCours.get(cle);                             // déjà demandée ?
    if (enRoute) return enRoute;                                        // la même réponse pour les deux demandes
    const demande = this.#chercher(astre, z, x, y).then((png) => {   // dans BP, sinon chez la source
      if (png) this.#garder(cle, png);                                  // gardée pour les demandes suivantes
      return png;                                                       // tuile prête
    }).finally(() => this.#enCours.delete(cle));                        // plus en route
    this.#enCours.set(cle, demande);                                    // en route
    return demande;                                                     // tuile à venir
  }

  /**
   * Précharge dans BP les tuiles d'un astre, de son premier niveau servi au niveau donné (8.2), de la plus grossière à la plus
   * fine, sans attendre : seules celles qui manquent sont faites, deux à la fois. Sans BP, ou BP injoignable, rien n'est fait ;
   * une tuile en échec sera faite à sa première demande.
   */
  async precharger(astre: string, dernier: number): Promise<void> {
    if (!this.base) return;                                             // pas de base
    const presentes = await this.base.presentes(astre, dernier).catch(() => null);   // tuiles déjà gardées
    if (!presentes) return;                                             // base injoignable
    const aFaire: [number, number, number][] = [];                      // tuiles qui manquent
    for (let z = sourcesDAltitudes[astre].premier; z <= dernier; z++) for (let y = 0; y < 2 ** z; y++) for (let x = 0; x < 2 ** (z + 1); x++) if (!presentes.has(`${z}/${x}/${y}`)) aFaire.push([z, x, y]);   // grille géographique, niveau après niveau
    const ouvrier = async (): Promise<void> => {   // un téléchargement à la fois
      for (let suivante = aFaire.shift(); suivante && !this.#arrete; suivante = aFaire.shift()) {   // tuile suivante, tant que le serveur tourne
        const [z, x, y] = suivante;                                     // ses numéros
        const png = await this.#faire(astre, z, x, y).catch(() => null);   // source muette : tuile laissée à plus tard
        if (png) await this.base?.ecrire(astre, z, x, y, png).catch(ignorer);   // gardée
      }
    };
    await Promise.all(Array.from({ length: SIMULTANES }, ouvrier));     // ouvriers en parallèle
  }

  /** Arrête le préchargement : le serveur s'arrête. */
  arreter(): void {
    this.#arrete = true;                                                // les ouvriers s'arrêtent après leur tuile
  }

  /** Tuile gardée dans BP, sinon faite chez sa source et gardée dans BP. */
  async #chercher(astre: string, z: number, x: number, y: number): Promise<Buffer | null> {
    const gardee = await this.base?.lire(astre, z, x, y).catch(() => null);   // BP, si elle répond
    if (gardee) return gardee;                                          // déjà faite
    const png = await this.#faire(astre, z, x, y);                      // faite chez la source
    await this.base?.ecrire(astre, z, x, y, png).catch(ignorer);        // gardée pour les autres demandes et les prochains démarrages
    return png;                                                         // tuile prête
  }

  /** Fait une tuile : altitudes demandées à l'ImageServer de l'astre, puis réencodées en Terrarium PNG. */
  async #faire(astre: string, z: number, x: number, y: number): Promise<Buffer> {
    const { serveur, reference, borne } = sourcesDAltitudes[astre];     // source de l'astre
    const releve = lireTiff(await this.telecharger(adresseExport(serveur, reference, z, x, y)));   // altitudes reçues
    if (releve.largeur !== COTE || releve.hauteur !== COTE) throw new Error('relief : tuile de taille inattendue');   // réponse inutilisable
    return ecrirePng(terrarium(releve, borne), COTE, COTE);             // tuile Terrarium
  }

  /** Garde une tuile en mémoire, en oubliant les plus anciennes au-delà du poids permis. */
  #garder(cle: string, png: Buffer): void {
    this.#memoire.set(cle, png);                                        // la plus récente
    this.#octets += png.length;                                         // poids ajouté
    for (const [ancienne, octets] of this.#memoire) {   // de la plus ancienne à la plus récente
      if (this.#octets <= MEMOIRE) break;                               // assez de place
      this.#memoire.delete(ancienne);                                   // oubliée
      this.#octets -= octets.length;                                    // poids retiré
    }
  }
}
