/**
 * Interface fixe sur téléphone : l'écran ne zoome jamais, et rien ne change de place.
 *
 * Trois causes corrigées ici (iOS Safari surtout) :
 * 1. Pincer ou toucher deux fois l'interface (hors scène 3D) zoomait toute la page : les bandeaux sortaient de l'écran
 *    et se chevauchaient. Les gestes de zoom de la page (gesturestart / gesturechange / gestureend, propres à Safari)
 *    sont annulés ; la scène 3D garde ses propres gestes (événements pointer sur son canvas).
 * 2. À l'ouverture du clavier, Safari fait défiler la page pour montrer le champ ; à la fermeture, ce défilement
 *    restait : les éléments « fixes » étaient décalés. Après la sortie d'un champ, la page revient en haut.
 * 3. Le zoom automatique sur un champ de moins de 16 px est réglé côté styles (scene.css) et par la balise viewport.
 */

/** Gestes de zoom de la page propres à Safari. */
const GESTURES = ['gesturestart', 'gesturechange', 'gestureend'];
/** Champs de saisie (le clavier s'ouvre pour eux). */
const FIELD = 'input, textarea, select, [contenteditable="true"]';

/** Annule le zoom de la page. */
const block = (e) => e.preventDefault();

/** Remet la page à sa place si un défilement est resté après la fermeture du clavier. */
function settle() {
  // Encore dans un champ (passage d'un champ à l'autre) : le clavier reste ouvert, rien à faire.
  if (document.activeElement?.matches?.(FIELD)) return;
  let moved = false;
  // Page défilée : remise en haut à gauche, là où sont calculés les éléments fixes.
  if (window.scrollX || window.scrollY) { window.scrollTo(0, 0); moved = true; }
  // Même chose pour les conteneurs racine, que Safari peut aussi faire défiler.
  for (const el of [document.documentElement, document.body, document.getElementById('root')]) {
    if (el && (el.scrollTop || el.scrollLeft)) { el.scrollTop = 0; el.scrollLeft = 0; moved = true; }
  }
  // Les zones du téléphone (bandeau, dock, navball) se remesurent sur la page remise en place : sinon elles gardaient
  // les positions lues pendant le décalage, et les éléments se chevauchaient.
  if (moved) window.dispatchEvent(new Event('resize'));
}

/**
 * Installe les protections (une seule fois) ; rend la fonction qui les retire.
 * Sans effet hors navigateur (tests, rendu serveur).
 */
export function installFixedViewport() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  if (window.__fixedViewport) return window.__fixedViewport;
  for (const t of GESTURES) document.addEventListener(t, block, { passive: false });
  // Sortie d'un champ : on attend la fin de l'animation de fermeture du clavier.
  let timer = 0;
  const onFocusOut = () => { clearTimeout(timer); timer = setTimeout(settle, 120); };
  document.addEventListener('focusout', onFocusOut);
  // Le clavier qui se ferme redimensionne la zone visible : même remise en place.
  const vv = window.visualViewport;
  const onVvResize = () => { clearTimeout(timer); timer = setTimeout(settle, 120); };
  vv?.addEventListener('resize', onVvResize);
  const remove = () => {
    for (const t of GESTURES) document.removeEventListener(t, block);
    document.removeEventListener('focusout', onFocusOut);
    vv?.removeEventListener('resize', onVvResize);
    clearTimeout(timer);
    window.__fixedViewport = null;
  };
  window.__fixedViewport = remove;
  return remove;
}
