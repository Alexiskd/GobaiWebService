// Certificat d'authenticité de l'app : servi à la fenêtre Node (Data Matrix) et vérifié quand on scanne le code.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Controller, Get, Header, Query, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { certificat, dateCompacte, pageVerification, verifier, type Certificat, type CertificatFields } from '../services/core/authenticite/authenticite';

/** Version lue une fois dans backend/package.json (même chemin relatif depuis src/ et depuis dist/). */
const VERSION = (() => {
  try {
    return String(JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')).version || '0.0.0');
  } catch {
    return '0.0.0';
  }
})();

/** Date de mise en service de ce build : le démarrage du processus (un redéploiement la renouvelle). */
const DEMARRAGE = dateCompacte(new Date());

/** Champs du build en cours. */
const champs = (): CertificatFields => ({
  version: VERSION,
  build: (process.env.RENDER_GIT_COMMIT?.trim().toLowerCase() || 'local').slice(0, 7),
  date: DEMARRAGE,
});

/** Secret du serveur (posé par main.ts avant la création de l'app). */
const secret = (): string => {
  const s = process.env.SESSION_SECRET?.trim();
  if (!s) throw new ServiceUnavailableException('Secret du serveur indisponible.');
  return s;
};

@ApiTags('Service')
@Controller('authenticite')
export class AuthenticiteController {
  @Get()
  @Header('Cache-Control', 'public, max-age=3600')
  @ApiOperation({ summary: 'Certificat d’authenticité', description: 'Informations pratiques de l’app signées par le serveur, et l’adresse de vérification à encoder dans le Data Matrix.' })
  @ApiOkResponse({ description: '{ app, site, version, build, date, signature, contenu }' })
  get(): Certificat {
    return certificat(secret(), champs());
  }

  @Get('verifier')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Vérifier un Data Matrix', description: 'Page HTML ouverte en scannant le Data Matrix : authentique ou non reconnu.' })
  verifier(@Query('v') v?: string, @Query('b') b?: string, @Query('d') d?: string, @Query('s') s?: string): string {
    const f = { version: v, build: b, date: d };
    return pageVerification(verifier(secret(), f, s), f);
  }
}
