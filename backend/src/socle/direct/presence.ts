/** Compte les visiteurs présents et dit si le plafond est atteint (chapitre 10 : le site ne plante jamais). */
export class Presence {
  private nombre = 0;                                       // visiteurs connectés en ce moment

  constructor(private readonly plafond: number) {}          // nombre de visiteurs acceptés en même temps

  /** Un visiteur vient d'ouvrir le flux « direct ». */
  entrer(): void {
    this.nombre += 1;                                       // une place de plus est occupée
  }

  /** Un visiteur vient de fermer sa page ou de perdre sa connexion. */
  sortir(): void {
    this.nombre = Math.max(0, this.nombre - 1);             // la place se libère, sans jamais passer sous zéro
  }

  /** Nombre de visiteurs présents. */
  get visiteurs(): number {
    return this.nombre;                                     // lecture seule du compteur
  }

  /** Vrai quand toutes les places sont prises : la page d'attente prend le relais. */
  get complet(): boolean {
    return this.nombre >= this.plafond;                     // plafond atteint ou dépassé
  }
}
