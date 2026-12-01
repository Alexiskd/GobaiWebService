/**
 * Orientation du téléphone suivie en continu (gyroscope et boussole), pour la sphère de position. Aucune demande
 * d'autorisation ici : sur iPhone elle est faite pendant l'appui sur « Ma position » (homePlace.readCompassOnce) ;
 * tant qu'elle n'est pas donnée, aucun événement n'arrive et `onEvent` n'est jamais appelé.
 */

/** Intervalle minimal entre deux mesures transmises (ms) : une douzaine par seconde suffit à une sphère fluide. */
export const ORIENTATION_INTERVAL_MS = 80;

/**
 * Écoute l'orientation de l'appareil et transmet à `onEvent` au plus une mesure par `minIntervalMs`. Quand
 * l'appareil envoie des mesures calées sur le nord (événement absolu, ou cap magnétique de l'iPhone), les autres sont
 * ignorées. En pause quand la page est cachée. Renvoie la fonction d'arrêt.
 * @param onEvent (event) => void
 */
// Déclare et exporte watchOrientation (début).
export function watchOrientation(onEvent, { target = globalThis.window, minIntervalMs = ORIENTATION_INTERVAL_MS, now = () => performance.now() } = {}) {
  // Sans capteur ou sans écouteur d'événements : rien à suivre.
  if (!target?.addEventListener || !target.DeviceOrientationEvent) return () => {};
  let lastAt = -Infinity, north = false;
  const handler = (event) => {
    // Page cachée : rien.
    if (target.document?.hidden) return;
    // Mesure calée sur le nord ?
    const absolute = event?.absolute === true || event?.webkitCompassHeading != null;
    // Dès qu'une mesure calée est arrivée, les mesures non calées sont ignorées.
    if (absolute) north = true; else if (north) return;
    // Cadence limitée.
    const t = now();
    if (t - lastAt < minIntervalMs) return;
    lastAt = t;
    onEvent(event);
  };
  const names = ['deviceorientationabsolute', 'deviceorientation'];
  names.forEach((name) => target.addEventListener(name, handler));
  return () => names.forEach((name) => target.removeEventListener(name, handler));
// Fin de watchOrientation.
}
