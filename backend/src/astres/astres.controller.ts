import { Controller, Get } from '@nestjs/common';            // décorateurs de route NestJS
import type { ListingDesAstres } from '../contrat/astres';   // forme de la réponse
import { AstresService } from './astres.service';            // listings lus au démarrage

/** Route du listing des astres : les composantes le lisent avant de dessiner (7.4). */
@Controller('astres')                                        // GET /api/v1/astres
export class AstresController {   // contrôleur géré par NestJS
  constructor(private readonly astres: AstresService) {}     // service injecté par NestJS

  /** Listing calculé à l'instant de la demande. */
  @Get()
  lire(): Promise<ListingDesAstres> {   // forme fixée par le contrat
    return this.astres.listing(Date.now());                  // positions à partir de maintenant
  }
}
