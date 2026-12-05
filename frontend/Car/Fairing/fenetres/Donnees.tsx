import { useSyncExternalStore } from 'react';                                         // abonnement de React
import { sAbonnerALaVue, vueEnCours } from '../../engines/systeme-solaire/vue.ts';     // couches dessinées par la scène

/**
 * Contenu de la fenêtre Données (6.4) : les sources des couches, des calques et du relief dessinés à l'écran, chacune avec l'attribution
 * demandée par sa licence et le lien de sa page (EF-303). Les téléchargements viendront en fin de lot (EF-207).
 */
export function Donnees() {
  const { couches, calques, relief } = useSyncExternalStore(sAbonnerALaVue, vueEnCours);   // couches, calques et relief dessinés à l'écran
  const sources = [...new Map([...couches.flatMap((couche) => couche.sources), ...calques, ...(relief ? [relief] : [])].map((source) => [source.credit, source])).values()];   // chaque source une fois : les sources du fond par ordre de priorité, puis celles des calques, puis le relief
  return (
    // une ligne par source, de la plus prioritaire à celle du monde entier, puis les calques et le relief
    <ul className="mt-3 flex flex-col gap-3">
      {/* chaque source servie */}
      {sources.map(({ nom, credit, lien }) => (
        // nom de la source, puis son attribution, qui mène à sa page
        <li key={credit}>
          {/* « IGN – Orthophotographies » */}
          <p className="t-body1">{nom}</p>
          {/* texte exigé par la licence, lien vers la source */}
          <a href={lien} target="_blank" rel="noreferrer" className="t-caption text-soft underline-offset-2 hover:text-ink hover:underline">
            {/* « IGN – BD ORTHO®, Licence Ouverte Etalab 2.0 » */}
            {credit}
          </a>
        </li>
      ))}
    </ul>
  );
}
