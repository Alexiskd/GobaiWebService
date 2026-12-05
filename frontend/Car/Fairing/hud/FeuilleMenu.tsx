import { Drawer } from '@base-ui/react/drawer';                                                              // feuille accessible de Base UI : elle monte du bas et se referme d'un glissement
import { useState, useSyncExternalStore } from 'react';                                                      // état et abonnement de React
import { basculerOmbre, ombreActive, sAbonnerALOmbre } from '../../engines/systeme-solaire/ombre.ts';      // bouton Ombre
import { basculer, fenetreOuverte, fenetresDeLaBarre, fenetresDuMenu, sAbonner, type IdFenetre } from '../fenetres/fenetres.ts';   // fenêtres et fenêtre ouverte
import { IconeCoche, IconeMenu } from '../kit/Icone.tsx';                                                    // icônes du kit
import { textes } from '../langues/langues.ts';                                                              // textes de l'interface dans la langue de la visite
import { choisirTheme, choixEnCours, choixPossibles, sAbonnerAuChoix } from '../theme/theme.ts';             // choix du thème

/** Sur téléphone (charte p. 9) : un seul bouton ⋯, sous le bandeau, et la feuille « Menu » en tuiles qui monte du bas. */
export function FeuilleMenu() {
  const ouverte = useSyncExternalStore(sAbonner, fenetreOuverte);       // fenêtre ouverte : sa tuile est pleine
  const ombre = useSyncExternalStore(sAbonnerALOmbre, ombreActive);     // ombre des astres active : sa tuile est pleine
  const choix = useSyncExternalStore(sAbonnerAuChoix, choixEnCours);    // thème choisi : auto, jour ou nuit
  const [montee, monter] = useState(false);                             // la feuille est-elle à l'écran ?
  const aller = (fenetre: IdFenetre): void => {   // une tuile de fenêtre est touchée
    basculer(fenetre);                                                  // sa fenêtre s'ouvre, ou se ferme si elle était ouverte
    monter(false);                                                      // la feuille redescend
  };
  const tuile = (fenetre: IdFenetre) => (   // tuile d'une fenêtre
    // pleine tant que sa fenêtre est ouverte
    <button key={fenetre} type="button" aria-pressed={ouverte === fenetre} onClick={() => aller(fenetre)} className="g-action g-tile">
      {/* « Astres », « Trajet », « Infos »… */}
      {textes.boutons[fenetre]}
    </button>
  );
  return (
    // racine de la feuille : Base UI gère l'ouverture, le glissement vers le bas, le clavier et le retour du focus
    <Drawer.Root open={montee} onOpenChange={monter}>
      {/* bouton ⋯ : en haut à droite, 16 px sous le bandeau ; cible de 44 px sous le doigt ; absent sur ordinateur */}
      <Drawer.Trigger aria-label={textes.menu} className="g-action g-icon-button absolute top-[calc(max(12px,env(safe-area-inset-top))_+_68px)] right-3 border border-edge bg-panel shadow-hud md:hidden">
        {/* trois points */}
        <IconeMenu />
      </Drawer.Trigger>
      {/* la feuille se dessine hors de l'interface, au-dessus de tout */}
      <Drawer.Portal>
        {/* tout l'écran : la feuille se pose en bas, à 12 px des bords ; un toucher ailleurs la referme */}
        <Drawer.Viewport className="fixed inset-0 flex items-end px-3 md:hidden">
          {/* panneau aux coins hauts de 18 px ; il suit le doigt pendant le glissement, puis monte ou descend en 150 ms */}
          <Drawer.Popup className="w-full rounded-t-[18px] border border-b-0 border-edge bg-panel px-[6px] pb-[max(18px,env(safe-area-inset-bottom))] shadow-hud outline-none [transform:translateY(var(--drawer-swipe-movement-y,0px))] transition-transform duration-150 ease-[ease] motion-reduce:transition-none data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:duration-0">
            {/* poignée : 56 × 6 px, relevés sur le dessin de la charte */}
            <div className="mx-auto mt-[13px] mb-3 h-[6px] w-14 rounded-full bg-faint" />
            {/* contenu de la feuille */}
            <Drawer.Content>
              {/* nom de la feuille, pour les lecteurs d'écran */}
              <Drawer.Title className="sr-only">{textes.menu}</Drawer.Title>
              {/* tuiles par trois, dans l'ordre du dessin : Astres, Trajet, Infos, puis Ombre, Données, Node, puis Galerie */}
              <div className="grid grid-cols-3 gap-[9px]">
                {/* fenêtres de la barre d'outils */}
                {fenetresDeLaBarre.map(tuile)}
                {/* Ombre : pleine tant que l'ombre des astres est active ; la feuille reste montée, l'ombre change sous les yeux (6.5) */}
                <button type="button" aria-pressed={ombre} onClick={() => basculerOmbre(performance.now())} className="g-action g-tile">
                  {/* « Ombre » */}
                  {textes.ombre}
                </button>
                {/* fenêtres du menu ⋯ */}
                {fenetresDuMenu.map(tuile)}
              </div>
              {/* choix du thème : un seul à la fois */}
              <div role="radiogroup" aria-labelledby="titre-theme">
                {/* titre du groupe, en surtitre */}
                <p id="titre-theme" className="t-overline px-[10px] pt-4 pb-2 text-soft uppercase">{textes.theme.titre}</p>
                {/* Auto, Jour, Nuit */}
                <div className="grid grid-cols-3 gap-[9px]">
                  {/* une tuile par choix */}
                  {choixPossibles.map((possible) => (
                    // la feuille reste montée : le thème change sous les yeux de l'utilisateur
                    <button key={possible} type="button" role="radio" aria-checked={choix === possible} onClick={() => choisirTheme(possible)} className="g-action g-tile">
                      {/* libellé du choix */}
                      {textes.theme[possible]}
                      {/* coche du choix en cours */}
                      {choix === possible ? <IconeCoche /> : null}
                    </button>
                  ))}
                </div>
              </div>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
