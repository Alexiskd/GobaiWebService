import { Bandeau } from './hud/Bandeau.tsx';   // bandeau de titre

/** Interface de l'application : la scène occupera tout l'écran, les éléments du HUD se rangent contre ses bords (charte p. 9). */
export function Fairing() {
  return (
    // surface plein écran, fond et encre de la palette ; rien ne dépasse de l'écran
    <main className="relative h-full overflow-hidden bg-bg text-ink">
      {/* nom, « En direct », date et heure */}
      <Bandeau />
    </main>
  );
}
