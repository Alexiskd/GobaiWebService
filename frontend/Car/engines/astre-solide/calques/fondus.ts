import type { Calque } from '@contrat/cartes';                              // calque servi

/** Fondu selon l'altitude : 0 au-dessus de la première borne, 1 sous la seconde, en douceur entre les deux. */
export function fondu(altitude: number, [haut, bas]: readonly [number, number]): number {
  const t = Math.min(1, Math.max(0, (haut - altitude) / (haut - bas)));     // part du fondu parcourue
  return t * t * (3 - 2 * t);                                               // départ et arrivée en douceur
}

/** Opacité d'un calque à une altitude, en m : il apparaît en descendant, ou disparaît, ou les deux (4.1 : l'altitude seule décide). */
export function opaciteCalque({ apparition, disparition }: Pick<Calque, 'apparition' | 'disparition'>, altitude: number): number {
  return (apparition ? fondu(altitude, apparition) : 1) * (disparition ? 1 - fondu(altitude, disparition) : 1);   // les deux fondus se multiplient
}
