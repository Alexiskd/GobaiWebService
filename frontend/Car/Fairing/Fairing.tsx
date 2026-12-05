import { Scene } from '../engines/systeme-solaire/Scene.tsx';   // scène 3D, sous le HUD
import { EcranDeChargement } from './chargement/EcranDeChargement.tsx';   // écran de chargement, par-dessus tout
import { Fenetre } from './fenetres/Fenetre.tsx';       // fenêtre ouverte, sur le côté droit
import { Attribution } from './hud/Attribution.tsx';  // lien d'attribution des données, en bas à droite
import { Bandeau } from './hud/Bandeau.tsx';            // bandeau de titre
import { BarreOutils } from './hud/BarreOutils.tsx';    // barre d'outils de l'ordinateur
import { FeuilleMenu } from './hud/FeuilleMenu.tsx';    // bouton ⋯ et feuille Menu du téléphone

/** Interface de l'application : la scène occupe tout l'écran, les éléments du HUD se rangent contre ses bords (charte p. 9). */
export function Fairing() {
  return (
    // surface plein écran, fond et encre de la palette ; rien ne dépasse de l'écran
    <main className="relative h-full overflow-hidden bg-bg text-ink">
      {/* tout l'écran, en dessous : le système solaire en 3D */}
      <Scene />
      {/* en haut à gauche : nom, « En direct », date et heure */}
      <Bandeau />
      {/* sur ordinateur, en bas à gauche : Astres, Trajet, Infos et le menu ⋯ */}
      <BarreOutils />
      {/* en bas à droite, tant qu'un globe dessine ses couches : le lien d'attribution des données */}
      <Attribution />
      {/* sur téléphone, sous le bandeau : le bouton ⋯, qui fait monter la feuille Menu */}
      <FeuilleMenu />
      {/* la fenêtre ouverte, s'il y en a une : en haut à droite sur ordinateur, en bas sur téléphone */}
      <Fenetre />
      {/* par-dessus tout, jusqu'à la première image complète de la scène */}
      <EcranDeChargement />
    </main>
  );
}
