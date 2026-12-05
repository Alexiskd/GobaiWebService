import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';   // service NestJS lancé au démarrage
import type { ListingDesAstres } from '../contrat/astres';                   // forme servie
import { ConfigService } from '../socle/config/config.service';             // adresses des sources et du cache
import { assembler } from './calcul/listing';                               // listing à l'instant demandé
import { catalogue } from './catalogue/catalogue';                          // astres à demander
import { ecritsEnDur } from './catalogue/ecrits-en-dur';                    // astres qui ne dépendent d'aucune source
import { ecrireCache, lireCache } from './sources/cache';                   // cache disque des listings
import { lireHorizons, requete, type OrbiteLue } from './sources/horizons'; // listing des orbites
import { telecharger } from './sources/reseau';                             // accès aux sources
import { lireUsgs, type Physique } from './sources/usgs';                   // listing des paramètres physiques

/** Délai avant de relire une source qui n'a pas répondu : quinze minutes. */
const RELECTURE = 15 * 60 * 1000;

/**
 * Domaine Astres (7.2) : lit au démarrage les deux listings, Horizons pour les orbites et USGS pour les paramètres
 * physiques, les garde sur disque, et sert le listing calculé à l'instant de chaque demande (EF-101 à EF-103).
 */
@Injectable()
export class AstresService implements OnApplicationBootstrap {   // une seule instance, partagée par la route
  private orbites = new Map<number, OrbiteLue>();       // listing Horizons, par code NAIF
  private physiques = new Map<number, Physique>();      // listing USGS, par code NAIF
  private pret: Promise<void> = Promise.resolve();      // fin de la lecture du démarrage

  constructor(private readonly config: ConfigService) {}   // réglages injectés par NestJS

  /** Lance la lecture des listings sans retarder l'ouverture du serveur. */
  onApplicationBootstrap(): void {
    this.pret = this.lireAuDemarrage();                 // la route de santé répond pendant ce temps
  }

  /** Listing à l'instant donné, une fois la lecture du démarrage terminée. */
  async listing(maintenant: number): Promise<ListingDesAstres> {
    await this.pret;                                    // quelques secondes au plus après un démarrage
    return { astres: assembler(this.orbites, this.physiques, maintenant) };   // positions calculées pour cet instant
  }

  /** Reprend le cache disque, puis lit les deux sources en même temps. */
  private async lireAuDemarrage(): Promise<void> {
    const [orbites, physiques] = await Promise.all([    // les deux fichiers du cache
      lireCache<[number, OrbiteLue]>(this.config.dossierCache, 'horizons'),   // orbites gardées
      lireCache<[number, Physique]>(this.config.dossierCache, 'usgs'),        // paramètres gardés
    ]);
    this.orbites = new Map(orbites ?? []);              // le cache sert tant que la source n'a pas répondu
    this.physiques = new Map(physiques ?? []);          // idem pour les paramètres physiques
    await Promise.all([this.lireUsgs(), this.lireOrbites()]);   // les deux listings en parallèle
  }

  /** Lit le listing USGS ; en cas d'échec, garde le cache et relit plus tard. */
  private async lireUsgs(): Promise<void> {
    try {                                               // la source peut ne pas répondre
      const physiques = lireUsgs(await telecharger(this.config.usgs));   // listing frais
      if (physiques.size === 0) throw new Error('listing USGS illisible'); // format inattendu : traité comme une panne
      this.physiques = physiques;                       // remplace le cache en mémoire
      await ecrireCache(this.config.dossierCache, 'usgs', [...physiques]);   // et sur disque
    } catch {                                           // source muette ou réponse inutilisable
      this.relire(() => this.lireUsgs());               // nouvel essai dans quinze minutes
    }
  }

  /** Lit le listing Horizons, astre par astre ; à la première panne, garde le cache et relit plus tard. */
  private async lireOrbites(): Promise<void> {
    const instant = Date.now();                         // même instant pour tous les éléments
    try {                                               // la source peut tomber en cours de lecture
      for (const { id, naif, parent } of catalogue) {   // parents d'abord, comme dans le catalogue
        const centre = catalogue.find((entree) => entree.id === parent);   // astre central
        if (ecritsEnDur[id] || !centre) continue;       // écrit en dur, ou Soleil : rien à demander
        const lue = lireHorizons(await telecharger(requete(this.config.horizons, naif, centre.naif, instant))); // une requête par astre
        if (lue) this.orbites.set(naif, lue);           // astre inconnu de Horizons : l'ancienne valeur reste
      }
      await ecrireCache(this.config.dossierCache, 'horizons', [...this.orbites]);   // listing complet gardé
    } catch {                                           // panne réseau ou erreur HTTP
      this.relire(() => this.lireOrbites());            // nouvel essai dans quinze minutes
    }
  }

  /** Programme une nouvelle lecture d'une source, sans retenir le serveur à l'arrêt. */
  private relire(lecture: () => Promise<void>): void {
    setTimeout(() => void lecture(), RELECTURE).unref();   // unref : la minuterie seule ne garde pas le processus en vie
  }
}
