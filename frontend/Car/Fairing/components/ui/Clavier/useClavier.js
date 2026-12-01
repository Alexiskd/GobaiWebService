// Crochets du clavier intégré : langue de l'interface, et attributs à poser sur un champ pour qu'il s'en serve.
import { useSyncExternalStore } from 'react';
// Requête d'écran du kit.
import { useMediaQuery } from '@/Fairing/kit';
import { layoutFor } from './clavier.layouts.js';

/** Téléphone : écran tactile, étroit ou bas (mêmes seuils que l'interface compacte). */
export const CLAVIER_QUERY = '(pointer: coarse) and (max-width: 720px), (pointer: coarse) and (max-height: 500px)';
/** Champs qui ouvrent le clavier intégré. */
export const CLAVIER_FIELDS = 'input[data-clavier], textarea[data-clavier]';

/** Abonnement à la langue de la page (attribut `lang` de <html>, posé par la traduction automatique). */
function subscribeLang(notify) {
  // L'attribut est surveillé : la langue peut arriver après le premier affichage.
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  return () => observer.disconnect();
// Fin de subscribeLang.
}

/** Langue de l'interface (« fr », « en », « ar »…). */
export function useInterfaceLang() {
  return useSyncExternalStore(subscribeLang, () => document.documentElement.lang || 'fr', () => 'fr');
// Fin de useInterfaceLang.
}

/** Attributs d'un champ servi par le clavier intégré : repère, et clavier du téléphone tenu fermé. */
const ON = Object.freeze({ 'data-clavier': '', inputMode: 'none' });
/** Aucun attribut : ordinateur, ou langue que le clavier intégré ne sait pas écrire. */
const OFF = Object.freeze({});

/**
 * Attributs à étaler sur un <input> ou un <textarea> (`inputProps`) : sur téléphone, quand la langue de l'interface a
 * une disposition, le champ ouvre le clavier intégré et le clavier du téléphone ne s'ouvre pas. Sinon rien ne change.
 */
export function useClavierProps() {
  const phone = useMediaQuery(CLAVIER_QUERY);
  const lang = useInterfaceLang();
  return phone && layoutFor(lang) ? ON : OFF;
// Fin de useClavierProps.
}
