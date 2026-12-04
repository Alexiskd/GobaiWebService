import { useEffect, useState, useSyncExternalStore } from 'react';   // état, cycle de vie et abonnement de React
import { IconeFermer } from '../kit/Icone.tsx';                       // croix du bouton Fermer
import { textes } from '../langues/langues.ts';                       // textes de l'interface dans la langue de la visite
import { fenetreOuverte, ouvrir, sAbonner } from './fenetres.ts';     // fenêtre ouverte et de quoi la fermer

/** Fenêtre ouverte, posée sur le côté droit de l'écran (charte p. 9). Elle reste vide sous son titre tant que son lot n'est pas construit. */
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
    // panneau de 320 px en haut à droite ; sur téléphone, sous le bandeau et sur toute la largeur ; il s'ouvre et se ferme en fondu de 150 ms
    <aside aria-labelledby="titre-fenetre" data-ouverte={ouverte ? '' : undefined} inert={!ouverte} className="g-panel absolute top-4 right-4 hidden w-80 p-[14px] opacity-0 transition-[opacity,display] transition-discrete duration-150 ease-[ease] motion-reduce:transition-none data-ouverte:block data-ouverte:opacity-100 starting:data-ouverte:opacity-0 max-md:inset-x-3 max-md:top-[calc(max(12px,env(safe-area-inset-top))_+_64px)] max-md:w-auto">
      {/* en-tête : le titre à gauche, le bouton Fermer à droite */}
      <header className="flex items-center justify-between gap-3">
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
    </aside>
  );
}
