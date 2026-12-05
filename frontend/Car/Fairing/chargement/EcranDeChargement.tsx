import { useSyncExternalStore } from 'react';                              // abonnement de React
import { Direct } from '../hud/Direct.tsx';                                // badge « En direct »
import { textes } from '../langues/langues.ts';                            // textes de la visite
import { chargementEnCours, sAbonnerAuChargement } from './chargement.ts';  // part du chargement faite

/**
 * Écran de chargement (5.15) : le nom de l'application et « En direct » comme dans le bandeau (EF-107, EF-1502),
 * puis la barre qui avance au rythme réel du chargement (EF-1501). Il s'efface dès la première image complète de la scène, tuiles du globe comprises (EF-1503, EF-308).
 */
export function EcranDeChargement() {
  const { part, fini } = useSyncExternalStore(sAbonnerAuChargement, chargementEnCours);   // avancée du chargement
  return (
    // tout l'écran, sur le fond de la page ; à la fin, fondu de 150 ms puis plus rien
    <div data-fini={fini ? '' : undefined} inert={fini} className="fixed inset-0 z-50 grid place-items-center bg-bg opacity-100 transition-[opacity,display] transition-discrete duration-150 ease-[ease] motion-reduce:transition-none data-fini:hidden data-fini:opacity-0">
      {/* le nom, puis la barre, centrés */}
      <div className="flex flex-col items-center gap-5">
        {/* même ligne que le bandeau : tuile du logo, nom, « En direct » de nuit */}
        <div className="flex items-center gap-[11px]">
          {/* tuile du logo : 36 px, comme dans le bandeau */}
          <span className="size-9 shrink-0 rounded-[10px] border border-rule bg-raised p-[2.6px]">
            {/* emblème : décoratif */}
            <img src="/logo.webp" alt="" width="640" height="349" className="size-full object-cover" />
          </span>
          {/* nom de l'application, qui ne se traduit jamais */}
          <p className="t-h5 flex items-center gap-2 whitespace-nowrap">
            {/* signe ∞ : bleu pur, graisse 800 */}
            <span className="font-[800] text-infinity">∞</span>{' '}
            {/* nom : encre, graisse 700 */}
            <span className="font-bold">Go白ناन्टех</span>{' '}
            {/* suite : gris doux, masquée sur téléphone */}
            <span className="font-normal text-soft max-md:hidden">α΄一하나א</span>
          </p>
          {/* « En direct », en rouge, aligné sur le nom (EF-107) */}
          <Direct />
        </div>
        {/* barre de chargement : 192 px sur 4 px, le filet du thème en fond */}
        <div role="progressbar" aria-label={textes.chargement} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)} className="h-1 w-48 overflow-hidden rounded-full bg-rule">
          {/* part faite, en bleu de la marque */}
          <div className="h-full rounded-full bg-primary transition-[width] duration-150 ease-[ease] motion-reduce:transition-none" style={{ width: `${part * 100}%` }} />
        </div>
      </div>
    </div>
  );
}
