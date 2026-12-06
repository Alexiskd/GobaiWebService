import { Controller, Get, Headers, Param, Res } from '@nestjs/common';   // décorateurs de route NestJS
import type { Response } from 'express';                          // réponse Express, écrite à la main
import { ReliefService } from './altitudes/relief.service';       // tuiles de relief des astres de NASA Trek
import { PaquetsService } from './paquets/paquets.service';       // tuiles des paquets hébergés dans le projet
import { traitsServis } from './traits';                          // traits de World Atlas, prêts à servir

/** Durée de cache des traits, des tuiles de relief et des paquets : un jour ; ils ne changent qu'avec une nouvelle version du serveur. */
const CACHE = 'public, max-age=86400';

/** Numéro de tuile écrit en chiffres seulement. */
const NUMERO = /^\d{1,7}$/;

/** Routes des cartes : les données que le serveur sert lui-même, dont les paquets de tuiles, à côté des tuiles chargées chez les sources (chapitre 8). */
@Controller('cartes')                                             // sous /api/v1/cartes
export class CartesController {   // contrôleur géré par NestJS
  constructor(private readonly relief: ReliefService, private readonly paquets: PaquetsService) {}   // services injectés par NestJS

  /**
   * Tuile d'un paquet hébergé dans le projet (EF-313), en JPEG ou en PNG, telle que sa source l'a servie. Une tuile que le paquet
   * n'a pas, comme celle que sa source n'a pas, répond 404 ; de même une source ou un niveau hors des paquets.
   */
  @Get('paquets/:source/:z/:x/:y')                                // GET /api/v1/cartes/paquets/lroc-wac/2/5/1
  async tuileDePaquet(@Param('source') id: string, @Param('z') z: string, @Param('x') x: string, @Param('y') y: string, @Res() reponse: Response): Promise<void> {   // réponse écrite à la main : le corps est une image
    const tuile = [z, x, y].every((numero) => NUMERO.test(numero)) ? await this.paquets.tuile(id, Number(z), Number(x), Number(y)) : null;   // image du paquet, ou rien
    if (!tuile) {   // hors des paquets, numéro mal écrit, ou tuile absente
      reponse.status(404).setHeader('Cache-Control', 'no-store').end();   // aucune tuile
      return;                                                     // rien d'autre à faire
    }
    reponse.setHeader('Cache-Control', CACHE);                    // gardée un jour par le navigateur
    reponse.type(tuile.type).send(tuile.octets);                  // image du paquet
  }

  /**
   * Tuile de relief Terrarium d'un astre de NASA Trek (EF-403), en grille géographique. Une tuile hors de la grille répond 404 ;
   * une source muette répond 204 sans corps et sans cache : le globe garde cet endroit plat, sans erreur en console (ENF-21).
   */
  @Get('relief/:astre/:z/:x/:y')                                  // GET /api/v1/cartes/relief/lune/3/5/2
  async tuileDeRelief(@Param('astre') astre: string, @Param('z') z: string, @Param('x') x: string, @Param('y') y: string, @Res() reponse: Response): Promise<void> {   // réponse écrite à la main : le corps est un PNG
    const numeros = [z, x, y];                                    // numéros de la tuile, tels qu'écrits
    if (!numeros.every((numero) => NUMERO.test(numero))) {   // numéro mal écrit
      reponse.status(404).setHeader('Cache-Control', 'no-store').end();   // aucune tuile
      return;                                                     // rien d'autre à faire
    }
    const png = await this.relief.tuile(astre, Number(z), Number(x), Number(y)).catch(() => undefined);   // undefined : source muette
    if (png === null) {   // hors de la grille servie
      reponse.status(404).setHeader('Cache-Control', 'no-store').end();   // aucune tuile
      return;                                                     // rien d'autre à faire
    }
    if (!png) {   // source muette
      reponse.status(204).setHeader('Cache-Control', 'no-store').end();   // redemandée plus tard
      return;                                                     // rien d'autre à faire
    }
    reponse.setHeader('Cache-Control', CACHE);                    // gardée un jour par le navigateur
    reponse.type('png').send(png);                                // tuile Terrarium
  }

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
