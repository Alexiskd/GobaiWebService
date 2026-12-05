import { Toolbar } from '@base-ui/react/toolbar';                                                    // barre d'outils accessible de Base UI
import { useSyncExternalStore } from 'react';                                                        // abonnement de React
import { basculerOmbre, ombreActive, sAbonnerALOmbre } from '../../engines/systeme-solaire/ombre.ts';  // bouton Ombre
import { basculer, fenetreOuverte, fenetresDeLaBarre, sAbonner } from '../fenetres/fenetres.ts';     // fenêtres ouvertes par la barre
import { textes } from '../langues/langues.ts';                                                      // textes de l'interface dans la langue de la visite
import { MenuPlus } from './MenuPlus.tsx';                                                           // menu ⋯

/** Barre d'outils de l'ordinateur (charte p. 9) : Astres, Trajet, Infos, Ombre, puis le menu ⋯. */
export function BarreOutils() {
  const ouverte = useSyncExternalStore(sAbonner, fenetreOuverte);   // fenêtre ouverte, ou aucune
  const ombre = useSyncExternalStore(sAbonnerALOmbre, ombreActive); // ombre des astres active, ou non
  const effacee = ouverte === 'itineraire';                         // la barre s'efface tant que l'Itinéraire est ouvert (6.2)
  return (
    // en bas à gauche ; masquée sur téléphone, où le bouton ⋯ et la feuille Menu la remplacent ; effacée, elle ne reçoit ni clic ni focus
    <Toolbar.Root aria-label={textes.outils} inert={effacee} className={`g-toolbar absolute bottom-4 left-4 transition-opacity duration-150 ease-[ease] motion-reduce:transition-none max-md:hidden ${effacee ? 'opacity-0' : 'opacity-100'}`}>
      {/* un bouton par fenêtre, dans l'ordre de la charte */}
      {fenetresDeLaBarre.map((fenetre) => (
        // le bouton ouvre sa fenêtre, puis la ferme ; plein tant qu'elle est ouverte
        <Toolbar.Button key={fenetre} aria-pressed={ouverte === fenetre} onClick={() => basculer(fenetre)} className="g-action g-tool">
          {/* « Astres », « Trajet », « Infos » */}
          {textes.boutons[fenetre]}
        </Toolbar.Button>
      ))}
      {/* Ombre : active ou retire l'ombre des astres, globe compris (6.5) ; enfoncé tant qu'elle est active */}
      <Toolbar.Button aria-pressed={ombre} onClick={() => basculerOmbre(performance.now())} className="g-action g-tool">
        {/* « Ombre » */}
        {textes.ombre}
      </Toolbar.Button>
      {/* bouton ⋯ et son menu */}
      <MenuPlus />
    </Toolbar.Root>
  );
}
