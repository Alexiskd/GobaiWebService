// État du clavier intégré, partagé entre le clavier (Clavier.jsx), les champs (useClavier.js) et la mise en page
// (useKeyboardInset, qui remonte le dock au-dessus de lui) : le champ visé et la hauteur du clavier affiché.
// Simple magasin : getClavier(), subscribeClavier(fn), et les trois actions ci-dessous.

/** État courant : `target` champ en cours de saisie (ou null), `height` hauteur du clavier affiché en pixels. */
let state = { target: null, height: 0 };
/** Abonnés aux changements. */
const listeners = new Set();

/** Remplace l'état et prévient les abonnés, seulement s'il a changé. */
function set(next) {
  if (next.target === state.target && next.height === state.height) return;
  state = next;
  // Hauteur publiée aussi en variable CSS (la carte de l'itinéraire s'en sert pour ne pas passer dessous).
  if (typeof document !== 'undefined') document.documentElement.style.setProperty('--clavier-h', `${state.height}px`);
  for (const fn of listeners) { try { fn(state); } catch { /* abonné défaillant */ } }
// Fin de set.
}

/** État courant. */
export const getClavier = () => state;
/** Hauteur du clavier affiché (0 s'il est fermé). */
export const getClavierHeight = () => state.height;

/** Abonnement ; renvoie la fonction de désabonnement. */
export function subscribeClavier(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
// Fin de subscribeClavier.
}

/** Ouvre le clavier pour un champ. */
export const openClavier = (el) => set({ ...state, target: el });
/** Ferme le clavier (sa hauteur revient à zéro). */
export const closeClavier = () => set({ target: null, height: 0 });
/** Note la hauteur du clavier affiché. */
export const setClavierHeight = (height) => set({ ...state, height: state.target ? Math.max(0, Math.round(height)) : 0 });
