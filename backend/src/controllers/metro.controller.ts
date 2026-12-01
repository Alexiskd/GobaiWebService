// Routes du métro, du RER et du Transilien : réseau (lignes, tunnels, stations) et trajets par la route.
import { BadRequestException, Controller, Get, Header, Query, Req, Res, ServiceUnavailableException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ROAD_PROFILES, RoadProfile, parseLatLon, routeCount } from '../services/locations/metro/road';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { MetroService } from '../services/locations/metro/metro.service';

// Routes sous /api/v1/metro.
@ApiTags('Métro')
@Controller('metro')
export class MetroController {
  constructor(private readonly metro: MetroService) {}

  // Route GET /api/v1/metro : description du module.
  @Get()
  @ApiOperation({ summary: 'Panorama du module Métro : source, temps réel, routes' })
  overview() {
    return {
      module: 'metro',
      description: 'Réseau du métro de Paris (lignes, tracés, tunnels, stations dans l’ordre) et prochains passages.',
      source: 'OpenStreetMap (ODbL) via Overpass, sans clé ; horaires de passage calculés par l’app ; trajets par la route : OSRM, sans clé.',
      endpoints: { reseau: '/api/v1/metro/reseau', trajet: '/api/v1/metro/trajet?mode=pied|velo|voiture&de=lat,lon&a=lat,lon&n=1..4' },
    };
  }

  // Route GET /api/v1/metro/reseau : le réseau complet (gardé 24 h sur le serveur).
  // Envoyé compressé (Brotli ou gzip, préparé une fois), avec une empreinte : une visite suivante reçoit « 304 ».
  @Get('reseau')
  @ApiOperation({ summary: 'Réseau du métro, du RER et du Transilien : lignes, missions (tracé 3D avec tunnels et viaducs, arrêts dans l’ordre), stations' })
  async reseau(@Req() req: Request, @Res() res: Response): Promise<void> {
    let p: Awaited<ReturnType<MetroService['payload']>>;
    try {
      p = await this.metro.payload();
    } catch {
      throw new ServiceUnavailableException('Réseau du métro momentanément indisponible');
    }
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    res.setHeader('ETag', p.etag);
    res.setHeader('Vary', 'Accept-Encoding');
    if (req.headers['if-none-match'] === p.etag) { res.status(304).end(); return; }
    const accept = String(req.headers['accept-encoding'] ?? '');
    const [body, encoding] = /\bbr\b/.test(accept) ? [p.br, 'br'] : /\bgzip\b/.test(accept) ? [p.gzip, 'gzip'] : [p.raw, null];
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (encoding) res.setHeader('Content-Encoding', encoding);
    res.setHeader('Content-Length', String(body.length));
    res.end(body);
  }

  // Route GET /api/v1/metro/trajet : trajet par la route à pied, à vélo ou en voiture (OSRM, sans clé).
  // `n` (1 à 4, 1 par défaut) : nombre de trajets voulus ; les variantes sont dans `alternatives`, triées par durée.
  @Get('trajet')
  @Header('Cache-Control', 'public, max-age=600')
  @ApiOperation({ summary: 'Trajet le plus rapide par la route (à pied, vélo ou trottinette, voiture ou moto), OpenStreetMap via OSRM, sans clé' })
  async trajet(@Query('mode') mode: string, @Query('de') de: string, @Query('a') a: string, @Query('n') n?: string) {
    if (!Object.prototype.hasOwnProperty.call(ROAD_PROFILES, mode)) throw new BadRequestException('mode : pied, velo ou voiture');
    const from = parseLatLon(de), to = parseLatLon(a);
    if (!from || !to) throw new BadRequestException('de et a : « lat,lon »');
    try {
      const r = await this.metro.road(mode as RoadProfile, from, to, routeCount(n));
      return r ? { found: true, mode, ...r } : { found: false, mode };
    } catch {
      throw new ServiceUnavailableException('Calcul du trajet par la route momentanément indisponible');
    }
  }
}
