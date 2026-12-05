import { Controller, Get, Headers, Res } from '@nestjs/common';   // décorateurs de route NestJS
import type { Response } from 'express';                          // réponse Express, écrite à la main
import { traitsServis } from './traits';                          // traits de World Atlas, prêts à servir

/** Durée de cache des traits : un jour ; ils ne changent qu'avec une nouvelle version du serveur. */
const CACHE = 'public, max-age=86400';

/** Routes des cartes : les données que le serveur sert lui-même, à côté des tuiles chargées chez les sources (chapitre 8). */
@Controller('cartes')                                             // sous /api/v1/cartes
export class CartesController {   // contrôleur géré par NestJS
  /** Frontières, littoraux et pays de la Terre (EF-305, EF-306), compressés quand le navigateur l'accepte. */
  @Get('traits')                                                  // GET /api/v1/cartes/traits
  traits(@Headers('accept-encoding') encodages: string | undefined, @Res() reponse: Response): void {   // réponse écrite à la main : le corps est déjà en JSON
    const { brute, compressee } = traitsServis();                 // JSON prêt, sous ses deux formes
    reponse.setHeader('Cache-Control', CACHE);                    // gardé un jour par le navigateur
    reponse.setHeader('Vary', 'Accept-Encoding');                 // la forme dépend du navigateur
    reponse.type('json');                                         // JSON en UTF-8
    if (!/\bgzip\b/.test(encodages ?? '')) {   // navigateur sans gzip
      reponse.send(brute);                                        // JSON brut
      return;                                                     // rien d'autre à faire
    }
    reponse.setHeader('Content-Encoding', 'gzip');                // corps compressé
    reponse.send(compressee);                                     // moins de la moitié du poids
  }
}
