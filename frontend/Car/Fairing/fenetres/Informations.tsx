import { useSyncExternalStore } from 'react';                              // abonnement de React
import { sAbonnerALaVue, vueEnCours } from '../../engines/systeme-solaire/vue.ts';   // ce que la scène montre
import { langue, textes } from '../langues/langues.ts';                    // langue et textes de la visite

/** Kilomètres écrits à la manière de la langue : « 31 449 » en français, « 31,449 » en anglais. */
const kilometres = new Intl.NumberFormat(langue, { maximumFractionDigits: 0 });

/**
 * Contenu de la fenêtre Informations (charte p. 9) : l'astre de référence et la distance à son centre (EF-106), puis, sous un filet,
 * « Relief réel », le seul niveau de relief (EF-1204), pour un astre qui en a un. Il ne se règle pas : il vient seul au zoom (4.1).
 */
export function Informations() {
  const { noms, distance, globe } = useSyncExternalStore(sAbonnerALaVue, vueEnCours);   // suivi image après image
  if (!noms) return null;                                                 // scène pas encore affichée
  return (
    // nom de l'astre, puis la distance en chiffres tabulaires
    <div className="mt-3">
      {/* « Terre » */}
      <p className="t-h4">{noms[langue]}</p>
      {/* « Distance · 31 449 km » */}
      <p className="t-body2 text-soft tabular-nums">{`${textes.distance} · ${kilometres.format(distance)} km`}</p>
      {/* filet, puis les lignes de l'astre : « Relief réel » pour un astre qui a un relief */}
      {globe?.relief && (
        // liste des lignes de la fiche, sous un filet comme sur le dessin de la charte
        <ul className="mt-3 border-t border-rule pt-[5px]">
          {/* ligne de 32 px, alignée sur les lignes de menu */}
          <li className="t-body1 flex h-8 items-center px-[10px]">{textes.relief}</li>
        </ul>
      )}
    </div>
  );
}
