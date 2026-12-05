/** Durée d'une fenêtre de mesure, en millisecondes. */
const FENETRE = 2000;

/**
 * Mesures du rendu, fenêtre de deux secondes après fenêtre (9.7) : intervalle entre deux images
 * et temps GPU réel en WebGPU (ENF-04). Elles ajustent les budgets sans jamais s'afficher.
 */
export class Mesures {
  private debut = -1;                                                    // début de la fenêtre en cours ; -1 : aucune
  private derniere = 0;                                                  // instant de la dernière image
  private intervalles = 0;                                               // somme des intervalles, chacun rapporté au temps visé
  private images = 0;                                                    // intervalles comptés
  private gpu = 0;                                                       // somme des temps GPU, rapportés au temps visé
  private gpus = 0;                                                      // temps GPU comptés

  /**
   * Note une image dessinée à l'instant donné, le temps visé entre deux images étant « vise » (ms).
   * Rend la charge de la fenêtre quand elle se ferme (1 : tout le temps disponible est pris), sinon null.
   */
  image(instant: number, vise: number): number | null {
    if (this.debut < 0) {   // première image
      this.debut = instant;                                              // la fenêtre commence
    } else if (instant - this.derniere < 4 * vise) {   // image suivante, sans pause
      this.intervalles += (instant - this.derniere) / vise;              // intervalle depuis l'image précédente, rapporté au temps visé
      this.images += 1;                                                  // un intervalle de plus
    }
    this.derniere = instant;                                             // repère de l'image suivante ; une pause (onglet caché) n'est pas comptée
    if (instant - this.debut < FENETRE || this.images === 0) return null;   // fenêtre encore ouverte
    const charge = Math.max(this.intervalles / this.images, this.gpus ? this.gpu / this.gpus : 0); // la plus lente des deux mesures
    this.debut = instant;                                                // nouvelle fenêtre
    this.intervalles = this.images = this.gpu = this.gpus = 0;           // compteurs remis à zéro
    return charge;                                                       // charge de la fenêtre écoulée
  }

  /** Note un temps GPU mesuré (ms), rapporté au temps visé entre deux images. */
  tempsGpu(duree: number, vise: number): void {
    if (!(duree > 0)) return;                                            // mesure absente ou impossible
    this.gpu += duree / vise;                                            // part du temps disponible prise par le GPU
    this.gpus += 1;                                                      // une mesure de plus
  }
}
