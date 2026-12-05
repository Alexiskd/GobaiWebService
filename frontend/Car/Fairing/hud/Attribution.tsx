import { type MouseEvent, useSyncExternalStore } from 'react';                        // évènement de clic et abonnement de React
import { sAbonnerALaVue, vueEnCours } from '../../engines/systeme-solaire/vue.ts';     // couches dessinées par la scène
import { ouvrir } from '../fenetres/fenetres.ts';                                     // ouverture d'une fenêtre
import { textes } from '../langues/langues.ts';                                       // textes de l'interface dans la langue de la visite

/** Clic sur le lien : la page reste en place, seule la fenêtre Données s'ouvre, et l'adresse la suit. */
function ouvrirLesDonnees(evenement: MouseEvent<HTMLAnchorElement>): void {
  evenement.preventDefault();                                             // pas de rechargement de la page
  ouvrir('donnees');                                                      // fenêtre Données, adresse « /donnees »
}

/**
 * Lien d'attribution des données (EF-303), en bas à droite : il reste visible tant qu'un globe dessine ses couches,
 * et ouvre la fenêtre Données, qui cite chaque source avec le texte demandé par sa licence.
 */
export function Attribution() {
  const { couches } = useSyncExternalStore(sAbonnerALaVue, vueEnCours);   // couches dessinées à l'écran
  return (
    // petit panneau contre le bord, caché sans couche : lisible sur l'imagerie comme sur l'espace ; cible de 44 px sous le doigt
    <a href="/donnees" hidden={couches.length === 0} onClick={ouvrirLesDonnees} className="g-action g-panel t-caption absolute right-4 bottom-4 px-2.5 py-1 text-soft hover:text-ink pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center max-md:bottom-[max(16px,env(safe-area-inset-bottom))]">
      {/* « Attribution des données » */}
      {textes.attribution}
    </a>
  );
}
