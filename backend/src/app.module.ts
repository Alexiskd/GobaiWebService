import { Module } from '@nestjs/common';             // décorateur de module NestJS
import { SocleModule } from './socle/socle.module';  // santé, direct et service du frontend

/** Module racine : il réunit les domaines du serveur. Au lot 1, le socle seul. */
@Module({ imports: [SocleModule] })                  // un domaine par module importé
export class AppModule {}   // classe vide : tout est dit par le décorateur
