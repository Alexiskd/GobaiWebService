import { textes } from '../langues/langues.ts';   // textes de l'interface dans la langue de la visite

/** Badge « En direct » (charte p. 4) : rouge, en capitales, avec un point qui pulse. Il suit le nom en thème nuit seulement. */
export function Direct() {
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
