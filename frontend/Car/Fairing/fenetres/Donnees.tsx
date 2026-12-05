import type { Astre } from '@contrat/astres';                            // astre dont le globe est dessiné
import type { Couche } from '@contrat/cartes';                          // fond de carte téléchargeable
import { useState, useSyncExternalStore } from 'react';                  // état et abonnement de React
import { sAbonnerALaVue, vueEnCours } from '../../engines/systeme-solaire/vue.ts';   // globe dessiné par la scène
import { langue, textes } from '../langues/langues.ts';                 // langue et textes de la visite

/**
 * Bouton de téléchargement d'un fond de carte (EF-207) : la carte du monde de la couche, en PNG. Le moteur de téléchargement se
 * charge au premier appui, avec CesiumJS ; le bouton reste grisé le temps de faire la carte. Un échec ne laisse rien à l'écran.
 */
function Telecharger({ astre, couche }: { astre: Astre; couche: Couche }) {
  const [enCours, poser] = useState(false);                              // carte en cours de fabrication
  const telecharger = (): void => {   // appui sur le bouton
    poser(true);                                                         // bouton grisé
    import('../../engines/astre-solide/imagerie/telechargement.ts')      // moteur chargé à part, avec CesiumJS
      .then(({ telechargerCouche }) => telechargerCouche(astre, couche)) // carte faite et enregistrée
      .catch(() => undefined)                                            // échec : rien n'est enregistré, sans message (ENF-21)
      .finally(() => poser(false));                                      // le bouton reprend
  };
  return (
    // bouton texte, au bleu de la marque ; grisé et occupé tant que la carte se fait
    <button type="button" disabled={enCours} aria-busy={enCours} aria-label={`${textes.telecharger} · ${couche.noms[langue]}`} onClick={telecharger} className="g-action g-text-button">
      {/* « Télécharger » */}
      {textes.telecharger}
    </button>
  );
}

/**
 * Contenu de la fenêtre Données (6.4) : les fonds de carte du globe dessiné, chacun avec son bouton de téléchargement (EF-207),
 * puis, sous un filet, les sources de ses couches, les teintes posées sur elles, puis les sources de ses calques, de son relief, de
 * ses lumières de la nuit, de ses nuages et des noms de ses continents, chacune avec l'attribution demandée par sa licence et le
 * lien de sa page (EF-303). Un astre dessiné par son modèle 3D cite le modèle (EF-202).
 */
export function Donnees() {
  const { globe } = useSyncExternalStore(sAbonnerALaVue, vueEnCours);   // astre dont le globe est dessiné, ou aucun
  if (!globe) return null;                                              // aucun globe : rien à citer
  const { couches, calques, relief, ombre, continents, modele } = globe; // ce que le globe dessine, ou le modèle 3D qui en tient lieu
  const fonds = couches.flatMap((couche) => couche.sources);            // sources du fond, par ordre de priorité
  const teintes = fonds.flatMap(({ teinte }) => (teinte ? [teinte] : [])); // couleurs posées sur leurs tuiles
  const sources = [...new Map([...fonds, ...teintes, ...calques, ...(relief ? [relief] : []), ...(ombre?.lumieres ? [ombre.lumieres] : []), ...(ombre?.nuages ? [ombre.nuages] : []), ...(continents ? [continents] : []), ...(modele ? [modele] : [])].map((source) => [source.credit, source])).values()];   // chaque source une fois : celles du fond, leurs teintes, puis les calques, le relief, les lumières, les nuages, les continents et le modèle 3D
  return (
    // fonds de carte, puis sources
    <div className="mt-3">
      {/* une ligne par fond de carte, alignée sur les lignes de menu */}
      <ul>
        {/* chaque fond de carte servi */}
        {couches.map((couche) => (
          // nom du fond de carte à gauche, bouton à droite
          <li key={couche.id} className="t-body1 flex min-h-8 items-center justify-between gap-3 pl-[10px]">
            {/* « Imagerie » */}
            <span>{couche.noms[langue]}</span>
            {/* « Télécharger » */}
            <Telecharger astre={globe} couche={couche} />
          </li>
        ))}
      </ul>
      {/* une ligne par source, sous un filet, de la plus prioritaire à celle du monde entier, puis les calques et le reste */}
      <ul className="mt-3 flex flex-col gap-3 border-t border-rule pt-3">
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
    </div>
  );
}
