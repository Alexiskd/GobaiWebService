// Barre de recherche d'itinéraire, sous le bandeau du logo, du titre et de l'heure (HudTop.jsx).
import { Suspense, lazy, useEffect, useState } from 'react';
// Rendu hors du bandeau, directement dans la page : la carte dépliée passe devant tout le reste de l'interface.
import { createPortal } from 'react-dom';
import { CircularProgress, IconButton, Tooltip } from '@/Fairing/kit';
import { CloseIcon, RouteIcon } from '../../ui/icons.jsx';

// Contenu chargé à la demande (moteur du métro, billets, itinéraire) : le bandeau reste léger au démarrage.
const TrajetContent = lazy(() => import('./Trajet.jsx').then((m) => ({ default: m.TrajetContent })));

/**
 * Repliée : un champ « Où allez-vous ? » de la largeur du bandeau. Touchée (ou bouton Trajet de la barre d'outils,
 * adresse /trajet) : la carte de l'itinéraire s'ouvre au premier plan, devant toute l'interface — sur téléphone, en
 * haut et sur toute la largeur de l'écran ; sur ordinateur, en colonne sur le côté droit seulement. Elle contient le
 * départ, l'arrivée, les trajets de chaque moyen et les billets. Échap ou × la replie ; le départ et l'arrivée restent.
 * `open` / `onOpen` / `onClose` : état déplié, tenu par la scène (panneau 'trip') ; `compact` : téléphone.
 */
export function ItineraireBar({ open, onOpen, onClose, compact = false }) {
  // Le contenu (recherche, calculs, métro, billets) n'est chargé qu'à la première ouverture.
  const [loaded, setLoaded] = useState(open);
  useEffect(() => { if (open) setLoaded(true); }, [open]);

  return (
    <div data-hud="itineraire" data-no-drag="" className={`itin-bar ${compact ? 'w-full' : ''}`} data-open={open ? '' : undefined}>
      {/* Repliée : faux champ de recherche (un bouton), qui déplie la barre et place le curseur dans l'arrivée. */}
      {!open && (
        <button type="button" onClick={onOpen} className="itin-bar-field" aria-label="Rechercher un itinéraire" aria-expanded="false">
          <RouteIcon fontSize="small" aria-hidden="true" />
          <span className="truncate flex-1 text-left">Où allez-vous ?</span>
          <span className="itin-bar-hint">Itinéraire</span>
        </button>
      )}
      {/* Dépliée (Échap ou × la replie, voir usePanels). Le contenu reste monté une fois replié : départ, arrivée et
          résultat sont gardés. */}
      {loaded && createPortal(
        <section aria-label="Itinéraire" data-hud="itineraire-carte" data-no-drag="" data-compact={compact ? '' : undefined} className="itin-bar-card" hidden={!open}>
          <div className="flex flex-row items-center gap-2 mb-2">
            <RouteIcon fontSize="small" aria-hidden="true" />
            <h2 className="t-subtitle2 m-0 flex-1">Itinéraire</h2>
            <Tooltip title="Replier">
              <IconButton onClick={onClose} aria-label="Replier l’itinéraire" className="w-9 h-9"><CloseIcon fontSize="small" /></IconButton>
            </Tooltip>
          </div>
          <Suspense fallback={<div className="flex flex-row gap-3 items-center p-2"><CircularProgress size={18} /><span className="t-body2">Chargement…</span></div>}>
            <TrajetContent open={open} autoFocus={open} onClose={onClose} />
          </Suspense>
        </section>,
        // Cible : le corps de la page (hors du bandeau, dont l'empilement resterait sous la barre d'outils).
        document.body,
      )}
    </div>
  );
}
