/** Opacité d'une source à une latitude, en degrés : entière jusqu'à la première latitude des pôles, nulle passé la seconde, en fondu linéaire entre les deux. */
export function opaciteAuxPoles(latitude: number, [debut, fin]: readonly [number, number]): number {
  return Math.min(1, Math.max(0, (fin - Math.abs(latitude)) / (fin - debut)));   // même fondu au nord et au sud
}

/** Vrai si une tuile, du nord au sud en degrés, est tout entière au-delà de l'effacement : rien à demander ni à dessiner. */
export function effaceeAuxPoles(nord: number, sud: number, [, fin]: readonly [number, number]): boolean {
  return sud >= fin || nord <= -fin;                                       // passé la seconde latitude, au nord ou au sud
}

/**
 * Arrêts du dégradé vertical qui efface une tuile vers les pôles : [place, de 0 en haut à 1 en bas ; opacité], aux bords de la tuile
 * et à chaque latitude où le fondu change de pente. En grille géographique, les rangées de pixels sont linéaires en latitude, comme
 * le fondu : le dégradé est exact.
 */
export function arretsAuxPoles(nord: number, sud: number, poles: readonly [number, number]): [number, number][] {
  const coudes = [poles[1], poles[0], -poles[0], -poles[1]].filter((latitude) => latitude < nord && latitude > sud);   // changements de pente dans la tuile, du nord au sud
  return [nord, ...coudes, sud].map((latitude) => [(nord - latitude) / (nord - sud), opaciteAuxPoles(latitude, poles)]);   // place et opacité de chaque arrêt
}

/**
 * Région d'une image équirectangulaire du monde entier, l'antiméridien à gauche et le pôle Nord en haut, sous le cadre d'une tuile
 * [ouest, sud, est, nord] en degrés : [x, y, largeur, hauteur] en pixels de l'image, fractions comprises.
 */
export function regionDuMonde([ouest, sud, est, nord]: readonly number[], largeur: number, hauteur: number): [number, number, number, number] {
  return [((ouest + 180) / 360) * largeur, ((90 - nord) / 180) * hauteur, ((est - ouest) / 360) * largeur, ((nord - sud) / 180) * hauteur];   // longitudes et latitudes à pas égaux
}
