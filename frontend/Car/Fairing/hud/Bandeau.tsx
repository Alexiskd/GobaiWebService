import { textes } from '../langues/langues.ts';   // textes de l'interface dans la langue de la visite
import { Direct } from './Direct.tsx';            // badge « En direct »
import { Horloge } from './Horloge.tsx';          // date et heure, seconde ligne du bandeau

/** Bandeau de titre (charte p. 4) : tuile du logo à gauche, nom sur la première ligne, date sur la seconde. */
export function Bandeau() {
  return (
    // panneau au rayon de 18 px, filet de 1 px, ombre portée : toute la largeur sur téléphone, en haut à gauche sur ordinateur
    <header className="absolute inset-x-3 top-[max(12px,env(safe-area-inset-top))] flex items-center gap-[11px] rounded-[18px] border border-edge bg-panel py-[7px] pr-[15px] pl-[7px] shadow-hud md:inset-x-auto md:top-4 md:left-4">
      {/* tuile du logo : 36 px, sur le fond surélevé ; la marge vaut un huitième de l'emblème (charte p. 3) */}
      <span className="size-9 shrink-0 rounded-[10px] border border-rule bg-raised p-[2.6px]">
        {/* emblème dessiné à la main : décoratif, donc sans texte de remplacement */}
        <img src="/logo.webp" alt="" width="640" height="349" decoding="async" className="size-full object-cover" />
      </span>
      {/* les deux lignes, centrées l'une sur l'autre */}
      <div className="flex min-w-0 flex-1 flex-col items-center">
        {/* première ligne : le nom, puis le badge */}
        <div className="flex h-[1.125rem] items-center">
          {/* titre de la page : le nom de l'application, qui ne se traduit jamais ; une espace sépare chaque partie pour qui lit le texte sans le voir */}
          <h1 className="t-h5 flex items-center gap-2 leading-[1.125rem] whitespace-nowrap">
            {/* signe ∞ : bleu pur, graisse 800 */}
            <span className="font-[800] text-infinity">∞</span>{' '}
            {/* nom : encre, graisse 700 */}
            <span className="font-bold">Go白ناन्टех</span>{' '}
            {/* suite : gris doux, graisse 400, masquée sur téléphone */}
            <span className="font-normal text-soft max-md:hidden">α΄一하나א</span>{' '}
            {/* sujet du site : lu par les moteurs de recherche et les lecteurs d'écran, sans être affiché (ENF-61) */}
            <span className="sr-only">{textes.sujet}</span>
          </h1>
          {/* « En direct », en thème nuit seulement */}
          <Direct />
        </div>
        {/* seconde ligne : date et heure */}
        <Horloge />
      </div>
    </header>
  );
}
