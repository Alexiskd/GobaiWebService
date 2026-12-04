import { textes } from '../langues/langues.ts';   // textes de l'interface dans la langue de la visite
import { Horloge } from './Horloge.tsx';          // date et heure, seconde ligne du bandeau

/** Badge « En direct » (charte p. 4) : rouge, en capitales, avec un point qui pulse. Il suit le nom en thème nuit seulement. */
function Direct() {
  return (
    // enveloppe : en thème jour, le badge se replie et s'efface en 600 ms, sans jamais changer d'un coup
    <span className="ml-2 grid grid-cols-[1fr] transition-[grid-template-columns,margin-left,opacity,visibility] duration-600 ease-linear motion-reduce:transition-none jour:invisible jour:ml-0 jour:grid-cols-[0fr] jour:opacity-0">
      {/* fenêtre de repli : elle se referme sur la pastille sans l'écraser */}
      <span className="min-w-0 overflow-hidden">
        {/* pastille : 18 px de haut, bord et fond tirés du rouge de la marque, texte de 10 px en capitales */}
        <span className="flex h-[18px] w-max items-center gap-[3px] rounded-full border border-live/55 bg-live/12 pr-2 pl-1 text-[0.625rem] leading-none font-bold tracking-[0.08em] whitespace-nowrap text-live uppercase">
          {/* halo du point */}
          <span className="grid size-3 shrink-0 place-items-center rounded-full bg-live/25">
            {/* point qui pulse, immobile si l'appareil demande moins d'animations */}
            <span className="size-1.5 animate-direct rounded-full bg-live motion-reduce:animate-none" />
          </span>
          {/* « En direct », dans la langue de la visite */}
          {textes.direct}
        </span>
      </span>
    </span>
  );
}

/** Bandeau de titre (charte p. 4) : tuile du logo à gauche, nom sur la première ligne, date sur la seconde. */
export function Bandeau() {
  return (
    // panneau au rayon de 18 px, filet de 1 px, ombre portée : toute la largeur sur téléphone, en haut à gauche sur ordinateur
    <header className="absolute inset-x-3 top-[max(12px,env(safe-area-inset-top))] flex items-center gap-[11px] rounded-[18px] border border-edge bg-panel py-[7px] pr-[15px] pl-[7px] shadow-hud sm:inset-x-auto sm:top-4 sm:left-4">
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
            <span className="font-normal text-soft max-sm:hidden">α΄一하나א</span>{' '}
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
