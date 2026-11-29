// Routes du métro de Paris : réseau (lignes, tunnels, stations) et prochains passages en temps réel.
import { Controller, Get, Header, NotFoundException, Param, ServiceUnavailableException } from '@nestjs/common';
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
      source: 'OpenStreetMap (ODbL) via Overpass, sans clé ; temps réel : API PRIM d’Île-de-France Mobilités (clé PRIM_API_KEY).',
      realtime: this.metro.realtime,
      endpoints: { reseau: '/api/v1/metro/reseau', passages: '/api/v1/metro/passages/:ref' },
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

  // Route GET /api/v1/metro/passages/:ref : prochains passages d'une station (temps réel, clé PRIM).
  @Get('passages/:ref')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Prochains passages en temps réel d’une station (identifiant IDFM), si la clé PRIM est réglée' })
  async passages(@Param('ref') ref: string) {
    if (!this.metro.realtime) return { realtime: false, items: [] };
    const items = await this.metro.passages(ref).catch(() => null);
    if (items === null) throw new NotFoundException('Pas de passages pour cette station');
    return { realtime: true, items };
  }
}
