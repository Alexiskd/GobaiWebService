import { Controller, Sse, type MessageEvent } from '@nestjs/common';   // route en flux d'évènements (SSE)
import type { Observable } from 'rxjs';                                // type du flux renvoyé
import { PagesService } from '../statique/pages.service';              // connaît la version du site
import { DirectService } from './direct.service';                      // ouvre le flux et compte le visiteur

/** Route du flux « direct », gardée ouverte par chaque page du site. */
@Controller('direct')                                                  // GET /api/v1/direct
export class DirectController {
  constructor(
    private readonly direct: DirectService,                            // flux et présence
    private readonly pages: PagesService,                              // version en ligne
  ) {}

  /** Envoie la version en ligne, puis un signe de vie régulier. */
  @Sse()
  suivre(): Observable<MessageEvent> {
    return this.direct.flux(this.pages.version);                       // NestJS ferme le flux quand la page se ferme
  }
}
