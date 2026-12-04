import { Menu } from '@base-ui/react/menu';                                              // menu accessible de Base UI
import { Toolbar } from '@base-ui/react/toolbar';                                        // bouton de barre d'outils de Base UI
import { useSyncExternalStore } from 'react';                                            // abonnement de React
import { fenetresDuMenu, ouvrir } from '../fenetres/fenetres.ts';                        // fenêtres ouvertes par le menu
import { IconeCoche, IconeMenu } from '../kit/Icone.tsx';                                // icônes du kit
import { textes } from '../langues/langues.ts';                                          // textes de l'interface dans la langue de la visite
import { choisirTheme, choixEnCours, choixPossibles, sAbonnerAuChoix, type Choix } from '../theme/theme.ts';   // choix du thème

/** Menu ⋯ de la barre d'outils : les fenêtres Données, Node et Galerie, puis le choix du thème. */
export function MenuPlus() {
  const choix = useSyncExternalStore(sAbonnerAuChoix, choixEnCours);                     // thème choisi : auto, jour ou nuit
  return (
    // racine du menu : Base UI gère l'ouverture, le clavier et le retour du focus
    <Menu.Root>
      {/* bouton ⋯, dernier bouton de la barre d'outils */}
      <Toolbar.Button render={<Menu.Trigger />} aria-label={textes.menu} className="g-action g-tool">
        {/* trois points */}
        <IconeMenu />
      </Toolbar.Button>
      {/* le menu se dessine hors de la barre, au-dessus de tout */}
      <Menu.Portal>
        {/* au-dessus du bouton, aligné sur son bord droit, à 12 px */}
        <Menu.Positioner side="top" align="end" sideOffset={12}>
          {/* panneau du menu : il apparaît et disparaît en fondu de 150 ms */}
          <Menu.Popup className="g-panel min-w-44 p-[5px] outline-none transition-opacity duration-150 ease-[ease] motion-reduce:transition-none data-ending-style:opacity-0 data-starting-style:opacity-0">
            {/* une ligne par fenêtre : Données, Node, Galerie */}
            {fenetresDuMenu.map((fenetre) => (
              // la ligne ouvre sa fenêtre, puis le menu se referme
              <Menu.Item key={fenetre} onClick={() => ouvrir(fenetre)} className="g-menu-item">
                {/* libellé de la fenêtre */}
                {textes.boutons[fenetre]}
              </Menu.Item>
            ))}
            {/* filet de séparation */}
            <Menu.Separator className="mx-[10px] my-[5px] h-px bg-rule" />
            {/* choix du thème : un seul à la fois */}
            <Menu.RadioGroup value={choix} onValueChange={(valeur) => choisirTheme(valeur as Choix)}>
              {/* titre du groupe, en surtitre */}
              <Menu.GroupLabel className="t-overline px-[10px] pt-2 pb-1 text-soft uppercase">{textes.theme.titre}</Menu.GroupLabel>
              {/* Auto, Jour, Nuit */}
              {choixPossibles.map((possible) => (
                // le menu reste ouvert : le thème change sous les yeux de l'utilisateur
                <Menu.RadioItem key={possible} value={possible} className="g-menu-item">
                  {/* libellé du choix, qui pousse la coche à droite */}
                  <span className="grow">{textes.theme[possible]}</span>
                  {/* coche du choix en cours */}
                  <Menu.RadioItemIndicator>
                    {/* trait de la coche */}
                    <IconeCoche />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
