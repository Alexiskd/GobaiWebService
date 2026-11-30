/**
 * Mesures du globe CesiumJS pour render-quality : images réellement dessinées par CesiumJS, temps de dessin, tuiles
 * en cours de chargement et tuiles de relief lues dans le Worker ou sur le fil principal.
 *
 * Avant : render-quality ne voyait que la scène three.js ; le globe CesiumJS, qui dessine la Terre et les astres
 * solides, n'était pas mesuré. Aucun affichage, aucun log console. Classe pure : testable sans navigateur.
 */

/** Relevé vide du globe (aucun globe, ou pas encore de mesure). */
// Déclare et exporte le relevé vide.
export const EMPTY_GLOBE = Object.freeze({
  // Globe affiché (superposition ou de près) ?
  shown: false,
  // Globe aux commandes (de près) ?
  active: false,
  // Images dessinées par CesiumJS par seconde.
  rendersPerSec: 0,
  // Temps moyen d'une image du globe (ms).
  renderMs: 0,
  // Image du globe la plus lente (ms).
  worstRenderMs: 0,
  // Tuiles du globe en cours de chargement (file de CesiumJS).
  tilesLoading: 0,
  // Tuiles de relief lues dans le Worker, depuis le début.
  reliefOffThread: 0,
  // Tuiles de relief lues sur le fil principal (secours), depuis le début.
  reliefMainThread: 0,
  // Tuiles de relief en échec, depuis le début.
  reliefFailed: 0,
// Fin du relevé vide.
});

// Déclare et exporte la classe GlobeMetrics.
export class GlobeMetrics {
  // Constructeur : fenêtre ouverte à `now`.
  constructor(now = 0) {
    // Ouverture de la fenêtre de mesure.
    this.since = now;
    // Images comptées dans la fenêtre.
    this.renders = 0;
    // Somme des temps de dessin (ms).
    this.sumMs = 0;
    // Plus long temps de dessin (ms).
    this.worstMs = 0;
    // Dernière taille connue de la file de tuiles.
    this.queue = 0;
  // Fin du constructeur.
  }

  /** Une image du globe dessinée, en `ms` millisecondes. Aucune allocation. */
  onRender(ms) {
    // Une image de plus.
    this.renders += 1;
    // Durée valable seulement (positive et finie).
    if (ms > 0 && Number.isFinite(ms)) {
      // Ajoutée à la somme.
      this.sumMs += ms;
      // Gardée si c'est la plus lente.
      if (ms > this.worstMs) this.worstMs = ms;
    // Fin du cas valable.
    }
  // Fin de onRender.
  }

  /** Taille de la file de tuiles de CesiumJS (globe.tileLoadProgressEvent). */
  onQueue(n) {
    // Gardée si c'est un nombre positif, sinon 0.
    this.queue = n > 0 ? n : 0;
  // Fin de onQueue.
  }

  /**
   * Relevé figé de la fenêtre écoulée depuis le relevé précédent, puis fenêtre rouverte à `now`.
   * @param {number} now instant du relevé (ms)
   * @param {{ shown?: boolean, active?: boolean }} state état du globe
   * @param {{ offThread?: number, mainThread?: number, failed?: number }|null} relief compteurs du chargeur de relief
   */
  snapshot(now, { shown = false, active = false } = {}, relief = null) {
    // Durée de la fenêtre (au moins 1 ms, pour ne jamais diviser par zéro).
    const span = Math.max(1, now - this.since);
    // Temps moyen par image (0 sans image).
    const avg = this.renders ? this.sumMs / this.renders : 0;
    // Relevé (début).
    const out = Object.freeze({
      // État du globe.
      shown, active,
      // Images par seconde, arrondies à l'unité.
      rendersPerSec: Math.round((this.renders * 1000) / span),
      // Temps moyen, au dixième de ms.
      renderMs: Math.round(avg * 10) / 10,
      // Image la plus lente, au dixième de ms.
      worstRenderMs: Math.round(this.worstMs * 10) / 10,
      // Tuiles en cours de chargement.
      tilesLoading: this.queue,
      // Compteurs du relief.
      reliefOffThread: relief?.offThread ?? 0, reliefMainThread: relief?.mainThread ?? 0, reliefFailed: relief?.failed ?? 0,
    // Fin du relevé.
    });
    // Fenêtre rouverte maintenant.
    this.since = now; this.renders = 0; this.sumMs = 0; this.worstMs = 0;
    // Le relevé.
    return out;
  // Fin de snapshot.
  }
// Fin de GlobeMetrics.
}
