import { Fenetre } from './fenetres/Fenetre.tsx';       // fenêtre ouverte, sur le côté droit
import { Bandeau } from './hud/Bandeau.tsx';            // bandeau de titre
import { BarreOutils } from './hud/BarreOutils.tsx';    // barre d'outils de l'ordinateur

/** Interface de l'application : la scène occupera tout l'écran, les éléments du HUD se rangent contre ses bords (charte p. 9). */
export function Fairing() {
  return (
    // surface plein écran, fond et encre de la palette ; rien ne dépasse de l'écran
    <main className="relative h-full overflow-hidden bg-bg text-ink">
      {/* en haut à gauche : nom, « En direct », date et heure */}
      <Bandeau />
      {/* en bas à gauche : Astres, Trajet, Infos et le menu ⋯ */}
      <BarreOutils />
      {/* en haut à droite : la fenêtre ouverte, s'il y en a une */}
      <Fenetre />
    </main>
  );
}
