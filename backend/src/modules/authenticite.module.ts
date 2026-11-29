// Module du certificat d'authenticité (Data Matrix anti-contrefaçon de la fenêtre Node).
import { Module } from '@nestjs/common';
import { AuthenticiteController } from '../controllers/authenticite.controller';

@Module({
  controllers: [AuthenticiteController],
})
export class AuthenticiteModule {}
