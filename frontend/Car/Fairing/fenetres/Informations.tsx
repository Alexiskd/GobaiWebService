import { useSyncExternalStore } from 'react';                              // abonnement de React
import { sAbonnerALaVue, vueEnCours } from '../../engines/systeme-solaire/vue.ts';   // ce que la scène montre
import { langue, textes } from '../langues/langues.ts';                    // langue et textes de la visite

/** Kilomètres écrits à la manière de la langue : « 31 449 » en français, « 31,449 » en anglais. */
const kilometres = new Intl.NumberFormat(langue, { maximumFractionDigits: 0 });

/** Contenu de la fenêtre Informations (charte p. 9) : l'astre de référence et la distance à son centre (EF-106). */
export function Informations() {
  const { noms, distance } = useSyncExternalStore(sAbonnerALaVue, vueEnCours);   // suivi image après image
  if (!noms) return null;                                                 // scène pas encore affichée
  return (
    // nom de l'astre, puis la distance en chiffres tabulaires
    <div className="mt-3">
      {/* « Terre » */}
      <p className="t-h4">{noms[langue]}</p>
      {/* « Distance · 31 449 km » */}
      <p className="t-body2 text-soft tabular-nums">{`${textes.distance} · ${kilometres.format(distance)} km`}</p>
    </div>
  );
}
