import { useEffect, useState, useSyncExternalStore } from 'react';   // état, cycle de vie et abonnement de React
import { IconeFermer } from '../kit/Icone.tsx';                       // croix du bouton Fermer
import { textes } from '../langues/langues.ts';                       // textes de l'interface dans la langue de la visite
import { Donnees } from './Donnees.tsx';                              // contenu de la fenêtre Données
import { fenetreOuverte, ouvrir, sAbonner } from './fenetres.ts';     // fenêtre ouverte et de quoi la fermer
import { Informations } from './Informations.tsx';                    // contenu de la fenêtre Informations

/**
 * Fenêtre ouverte : sur le côté droit de l'écran sur ordinateur (charte p. 9), en bas sur téléphone. Elle reste vide sous son titre
 * tant que son lot n'est pas construit. Plus haute que l'écran, son contenu défile sous l'en-tête, qui reste en place.
 */
export function Fenetre() {
  const ouverte = useSyncExternalStore(sAbonner, fenetreOuverte);     // fenêtre ouverte, ou aucune
  const [montree, garder] = useState(ouverte);                        // dernière fenêtre ouverte : son titre reste lisible pendant le fondu de fermeture
  if (ouverte && ouverte !== montree) garder(ouverte);                // une autre fenêtre s'ouvre : son titre remplace le précédent
  useEffect(() => {   // la touche Échap ferme la fenêtre
    if (!ouverte) return;                                             // aucune fenêtre : rien à écouter
    const surTouche = (evenement: KeyboardEvent): void => {   // à chaque touche enfoncée
      const dansUnMenu = evenement.target instanceof Element && evenement.target.closest('[role="menu"]') !== null;   // dans un menu ouvert, Échap ferme le menu, pas la fenêtre
      if (evenement.key === 'Escape' && !dansUnMenu) ouvrir(null);    // sinon Échap ferme la fenêtre
    };
    window.addEventListener('keydown', surTouche);                    // écoute tant qu'une fenêtre est ouverte
    return () => window.removeEventListener('keydown', surTouche);    // arrête d'écouter à la fermeture
  }, [ouverte]);                                                      // rebranché quand la fenêtre change
  return (
    // panneau de 320 px en haut à droite, 16 px au-dessus du bas de l'écran au plus ; sur téléphone, en bas de l'écran, sur toute la largeur et sur les trois quarts de sa hauteur au plus ; il s'ouvre et se ferme en fondu de 150 ms
    <aside aria-labelledby="titre-fenetre" data-ouverte={ouverte ? '' : undefined} inert={!ouverte} className="g-panel absolute top-4 right-4 hidden max-h-[calc(100dvh-2rem)] w-80 flex-col p-[14px] opacity-0 transition-[opacity,display] transition-discrete duration-150 ease-[ease] motion-reduce:transition-none data-ouverte:flex data-ouverte:opacity-100 starting:data-ouverte:opacity-0 max-md:inset-x-3 max-md:top-auto max-md:bottom-0 max-md:max-h-[75dvh] max-md:w-auto max-md:rounded-t-[18px] max-md:rounded-b-none max-md:border-b-0 max-md:pb-[max(18px,env(safe-area-inset-bottom))]">
      {/* en-tête : le titre à gauche, le bouton Fermer à droite ; il ne défile pas */}
      <header className="flex shrink-0 items-center justify-between gap-3">
        {/* titre de la fenêtre, en surtitre comme sur le dessin de la charte */}
        <h2 id="titre-fenetre" className="t-overline text-soft uppercase">
          {/* « Astres », « Itinéraire », « Galerie »… */}
          {montree ? textes.fenetres[montree] : ''}
        </h2>
        {/* bouton icône de 40 px, rentré dans la marge du panneau */}
        <button type="button" aria-label={textes.fermer} onClick={() => ouvrir(null)} className="g-action g-icon-button -my-2 -mr-2">
          {/* croix */}
          <IconeFermer />
        </button>
      </header>
      {/* contenu de la fenêtre, gardé lui aussi pendant le fondu de fermeture ; il défile quand il dépasse */}
      <div className="min-h-0 overflow-y-auto">
        {/* contenu de la fenêtre Informations */}
        {montree === 'informations' && <Informations />}
        {/* contenu de la fenêtre Données */}
        {montree === 'donnees' && <Donnees />}
      </div>
    </aside>
  );
}
