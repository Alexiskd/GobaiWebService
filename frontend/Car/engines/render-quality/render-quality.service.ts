import { Mesures } from './metrics/mesures.ts';                       // intervalles et temps GPU
import { budgetsDuProfil, gammeDe, profilDeLaGamme, type Appareil, type Gamme, type Profil } from './profiles/profils.ts'; // profils et gammes
import { Palier } from './thermal/palier.ts';                         // palier thermique estimé

/** Part de la résolution gardée à chaque palier thermique, de 0 à 3. */
const PAR_PALIER = [1, 0.8, 0.65, 0.5];

/** Avance tolérée sur l'horaire d'une image, en millisecondes : les instants donnés par le navigateur flottent un peu. */
const TOLERANCE = 2;

/**
 * render-quality (9.7) : point d'entrée unique des budgets de rendu. Il part de la gamme de l'appareil,
 * fixe la cadence des images, mesure le rendu et baisse les budgets quand l'appareil chauffe.
 */
export class RenderQuality {
  readonly gamme: Gamme;                                                 // gamme estimée de l'appareil
  readonly profil: Profil;                                               // profil « Auto » : celui de la gamme
  private readonly telephone: boolean;                                   // cadence du téléphone, ou de l'ordinateur
  private readonly palier = new Palier();                                // palier thermique estimé
  private readonly mesures = new Mesures();                              // mesures du rendu
  private prochaine = 0;                                                 // instant prévu de la prochaine image
  private readonly abonnes = new Set<() => void>();                      // moteurs prévenus d'un changement de budget

  constructor(appareil: Appareil) {   // une instance par visite
    this.gamme = gammeDe(appareil);                                      // haute, moyenne ou basse
    this.profil = profilDeLaGamme[this.gamme];                           // niveau de départ du rendu
    this.telephone = appareil.tactile;                                   // un écran au doigt suit la cadence du téléphone
  }

  /** Lissage des bords, fixé une fois à la création du rendu. */
  get lissage(): boolean {
    return budgetsDuProfil[this.profil].lissage;                         // selon le profil
  }

  /** Pixels dessinés par pixel CSS : la densité de l'écran, bornée par le profil, puis réduite selon le palier. */
  resolution(densite: number): number {
    return Math.max(0.5, Math.min(densite, budgetsDuProfil[this.profil].resolution) * PAR_PALIER[this.palier.valeur]); // jamais sous un demi-pixel
  }

  /** Erreur tolérée sur les tuiles des globes, en pixels : celle du profil, qui grandit quand l'appareil chauffe. */
  get tuiles(): number {
    return budgetsDuProfil[this.profil].tuiles / PAR_PALIER[this.palier.valeur];   // moins de tuiles à chaque palier
  }

  /** Temps accordé au dessin des tuiles entre deux images, en ms : celui du profil, réduit quand l'appareil chauffe. */
  get dessin(): number {
    return budgetsDuProfil[this.profil].dessin * PAR_PALIER[this.palier.valeur];   // moins de dessin à chaque palier
  }

  /** Pas du calcul des atmosphères le long d'un rayon de vue : ceux du profil, moins nombreux quand l'appareil chauffe, trois au moins. */
  get atmosphere(): number {
    return Math.max(3, Math.round(budgetsDuProfil[this.profil].atmosphere * PAR_PALIER[this.palier.valeur]));   // moins de pas à chaque palier
  }

  /** Temps visé entre deux images (ms) : 60 par seconde sur ordinateur ; 30 en mouvement et 20 au repos sur téléphone. */
  intervalle(enMouvement: boolean): number {
    if (!this.telephone) return 1000 / 60;                               // ENF-01
    return enMouvement ? 1000 / 30 : 1000 / 20;                          // ENF-02 et 9.7 (Repos)
  }

  /** Dit si l'image de cet instant doit être dessinée, pour tenir la cadence sans la dépasser. */
  aDessiner(instant: number, enMouvement: boolean): boolean {
    const vise = this.intervalle(enMouvement);                           // temps visé entre deux images
    if (instant < this.prochaine - TOLERANCE) return false;              // trop tôt : cette image est sautée
    this.prochaine = instant - this.prochaine > vise ? instant + vise : this.prochaine + vise; // en retard d'une image ou plus : l'horaire repart d'ici
    return true;                                                         // image à dessiner
  }

  /** Note une image dessinée ; à la fin de chaque fenêtre de mesure, le palier peut changer et les budgets avec lui. */
  dessinee(instant: number, enMouvement: boolean): void {
    const charge = this.mesures.image(instant, this.intervalle(enMouvement));   // charge, quand une fenêtre se ferme
    if (charge !== null && this.palier.noter(charge)) for (const abonne of this.abonnes) abonne();   // budgets changés : les moteurs s'adaptent
  }

  /** Note le temps GPU réel d'une image (ms), mesuré en WebGPU (ENF-04). */
  tempsGpu(duree: number, enMouvement: boolean): void {
    this.mesures.tempsGpu(duree, this.intervalle(enMouvement));          // rapporté au temps visé
  }

  /** Prévient un moteur à chaque changement de budget ; rend la fonction qui le désabonne. */
  sAbonner(abonne: () => void): () => void {
    this.abonnes.add(abonne);                                            // ajouté à la liste
    return () => {   // désabonnement
      this.abonnes.delete(abonne);                                       // retiré de la liste
    };
  }
}
