import { useSyncExternalStore } from 'react';                                         // abonnement de React
import { sAbonnerALaVue, vueEnCours } from '../../engines/systeme-solaire/vue.ts';     // couches dessinées par la scène

/**
 * Contenu de la fenêtre Données (6.4) : les couches dessinées à l'écran, chacune avec l'attribution
 * demandée par sa licence et le lien de sa source (EF-303). Les téléchargements viendront en fin de lot (EF-207).
 */
export function Donnees() {
  const { couches } = useSyncExternalStore(sAbonnerALaVue, vueEnCours);   // couches dessinées à l'écran
  return (
    // une ligne par couche, de la première, le fond par défaut, à la dernière
    <ul className="mt-3 flex flex-col gap-3">
      {/* chaque couche servie */}
      {couches.map(({ id, nom, credit, lien }) => (
        // nom de la source, puis son attribution, qui mène à sa page
        <li key={id}>
          {/* « Sentinel-2 cloudless 2016 » */}
          <p className="t-body1">{nom}</p>
          {/* texte exigé par la licence, lien vers la source */}
          <a href={lien} target="_blank" rel="noreferrer" className="t-caption text-soft underline-offset-2 hover:text-ink hover:underline">
            {/* « Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (…) » */}
            {credit}
          </a>
        </li>
      ))}
    </ul>
  );
}
