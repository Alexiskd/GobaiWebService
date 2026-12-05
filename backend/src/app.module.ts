import { Module } from '@nestjs/common';             // décorateur de module NestJS
import { AstresModule } from './astres/astres.module';   // listings des astres et calcul képlérien
import { CartesModule } from './cartes/cartes.module';   // données de carte servies par le serveur
import { SocleModule } from './socle/socle.module';  // santé, direct et service du frontend

/** Module racine : il réunit les domaines du serveur. */
@Module({ imports: [SocleModule, AstresModule, CartesModule] })   // un domaine par module importé
export class AppModule {}   // classe vide : tout est dit par le décorateur
