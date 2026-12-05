import { Controller, Get } from '@nestjs/common';            // décorateurs de route NestJS
import type { EtatDeSante } from '../../contrat/socle';      // forme de la réponse
import { PagesService } from '../statique/pages.service';    // connaît la version du site

/** Route de santé : Render l'interroge pour savoir si le déploiement peut recevoir le trafic. */
@Controller('health')                                        // GET /api/v1/health
export class SanteController {   // contrôleur géré par NestJS
  constructor(private readonly pages: PagesService) {}       // service injecté par NestJS

  /** Répond dès que le serveur est prêt, avec la version en ligne. */
  @Get()
  lire(): EtatDeSante {   // forme fixée par le contrat
    return { etat: 'ok', version: this.pages.version };      // réponse courte, sans calcul
  }
}
