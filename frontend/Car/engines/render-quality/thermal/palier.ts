/** Fenêtres tendues de suite avant de monter d'un palier : six secondes de charge trop haute. */
const MONTEE = 3;

/** Fenêtres à l'heure de suite avant de redescendre d'un palier, à l'essai : trente secondes. */
const DESCENTE = 15;

/**
 * Palier thermique estimé, de 0 à 3 (ENF-03). Le navigateur ne donne pas la température :
 * une charge qui reste trop haute fenêtre après fenêtre est le signe d'un appareil qui chauffe et ralentit.
 */
export class Palier {
  valeur = 0;                                                            // 0 : frais ; 3 : très chaud
  private tendues = 0;                                                   // fenêtres trop chargées de suite
  private calmes = 0;                                                    // fenêtres à l'heure de suite

  /** Note la charge d'une fenêtre (1 : tout le temps disponible est pris) ; rend vrai si le palier change. */
  noter(charge: number): boolean {
    this.tendues = charge > 1.1 ? this.tendues + 1 : 0;                  // au-delà du temps disponible
    this.calmes = charge <= 1.05 ? this.calmes + 1 : 0;                  // les images tombent à l'heure
    if (this.tendues >= MONTEE && this.valeur < 3) {   // charge trop haute qui dure
      this.valeur += 1;                                                  // un palier de plus : les budgets baissent
      this.tendues = 0;                                                  // nouvelle mesure avant le palier suivant
      return true;                                                       // les budgets changent
    }
    if (this.calmes >= DESCENTE && this.valeur > 0) {   // longtemps à l'heure
      this.valeur -= 1;                                                  // un palier de moins, à l'essai : s'il chauffe encore, il remontera
      this.calmes = 0;                                                   // nouvelle mesure avant le palier suivant
      return true;                                                       // les budgets changent
    }
    return false;                                                        // rien ne change
  }
}
