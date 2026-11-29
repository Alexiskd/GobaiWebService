// Routes du métro de Paris : réseau (lignes, tunnels, stations) et prochains passages en temps réel.
import { Controller, Get, Header, Param, ServiceUnavailableException } from '@nestjs/common';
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
      source: 'OpenStreetMap (ODbL) via Overpass, sans clé ; temps réel : API PRIM d’Île-de-France Mobilités (clé PRIM_API_KEY) ou, sans clé, API RATP communautaire (api-ratp.pierre-grimaud.fr).',
      prim: this.metro.realtime,
      endpoints: { reseau: '/api/v1/metro/reseau', passages: '/api/v1/metro/passages/:station' },
    };
  }

  // Route GET /api/v1/metro/reseau : le réseau complet (gardé 24 h sur le serveur).
  @Get('reseau')
  @Header('Cache-Control', 'public, max-age=3600')
  @ApiOperation({ summary: 'Réseau du métro : lignes, missions (tracé 3D avec tunnels et viaducs, arrêts dans l’ordre), stations' })
  async reseau() {
    try {
      return await this.metro.network();
    } catch {
      throw new ServiceUnavailableException('Réseau du métro momentanément indisponible');
    }
  }

  // Route GET /api/v1/metro/passages/:station : prochains passages en direct d'une station (identifiant du réseau ou IDFM).
  @Get('passages/:station')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Prochains passages en temps réel d’une station (PRIM si la clé est réglée, sinon API RATP sans clé)' })
  async passages(@Param('station') station: string) {
    const r = await this.metro.passages(station).catch(() => null);
    return r ? { realtime: true, source: r.source, items: r.items } : { realtime: false, source: null, items: [] };
  }
}
