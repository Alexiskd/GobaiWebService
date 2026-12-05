import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';   // service NestJS, lancé au démarrage
import { ConfigService } from '../../socle/config/config.service';      // adresse de BP
import { type Base, ouvrirBase } from './base';                         // tuiles gardées dans BP
import { PRECHARGE } from './sources';                                  // niveaux préchargés de la Lune
import { telechargerOctets, TuilesDeRelief } from './tuiles';           // fabrique des tuiles

/**
 * Relief des astres de NASA Trek (EF-403), servi par le serveur en tuiles Terrarium : la Lune préchargée dans BP au démarrage,
 * sans retarder l'ouverture du serveur ; Mars et Mercure faits à leur première demande, puis gardés.
 */
@Injectable()
export class ReliefService implements OnApplicationBootstrap, OnModuleDestroy {   // une seule instance, partagée par la route
  private readonly base: Base | null;                                   // BP, ou rien
  private readonly tuiles: TuilesDeRelief;                              // fabrique des tuiles

  constructor(config: ConfigService) {   // réglages injectés par NestJS
    this.base = ouvrirBase(config.base);                                // BP, si Render en donne l'adresse
    this.tuiles = new TuilesDeRelief(this.base, telechargerOctets);     // tuiles cherchées en mémoire, dans BP, puis chez NASA Trek
  }

  /** Lance le préchargement de la Lune sans retarder l'ouverture du serveur. */
  onApplicationBootstrap(): void {
    void this.tuiles.precharger('lune', PRECHARGE);                     // en arrière-plan ; rien sans BP
  }

  /** Arrête le préchargement et ferme BP avec le serveur. */
  async onModuleDestroy(): Promise<void> {
    this.tuiles.arreter();                                              // plus de nouvelle tuile
    await this.base?.fermer();                                          // connexions rendues
  }

  /** Tuile PNG d'un astre ; null si elle n'existe pas ; rejette si sa source ne répond pas. */
  tuile(astre: string, z: number, x: number, y: number): Promise<Buffer | null> {
    return this.tuiles.tuile(astre, z, x, y);                           // mémoire, BP, puis NASA Trek
  }
}
