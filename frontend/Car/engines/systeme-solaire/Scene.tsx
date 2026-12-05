import { useEffect, useRef } from 'react';                                // conteneur de la toile et cycle de vie
import { avancer, ETAPES, terminer } from '../../Fairing/chargement/chargement.ts';   // barre de l'écran de chargement

/**
 * Scène 3D du système solaire : elle occupe tout l'écran, sous le HUD (charte p. 9).
 * Le moteur et three.js se chargent à part, après l'interface.
 */
export function Scene() {
  const cadre = useRef<HTMLDivElement>(null);                             // conteneur de la toile
  useEffect(() => {   // au montage : lance la scène ; au démontage : l'arrête
    let arreter: (() => void) | undefined;                                // arrêt de la scène, une fois lancée
    let demontee = false;                                                 // le composant a quitté la page avant la fin du lancement
    import('./scene.ts')                                                  // moteur chargé à part, avec three.js
      .then(({ lancerLaScene }) => {   // moteur arrivé
        avancer(ETAPES.moteur);                                           // la barre avance
        return cadre.current ? lancerLaScene(cadre.current) : undefined;  // scène lancée dans le conteneur
      })
      .then((arret) => {   // scène prête
        if (demontee) arret?.();                                          // trop tard : arrêtée aussitôt
        else arreter = arret;                                             // gardée pour le démontage
      })
      .catch(terminer);                                                   // serveur ou carte graphique indisponible : l'interface s'affiche, sans scène ni message
    return () => {   // démontage
      demontee = true;                                                    // un lancement encore en cours s'arrêtera seul
      arreter?.();                                                        // scène arrêtée
    };
  }, []);
  // toile plein écran, posée avant le HUD : les éléments du HUD restent au-dessus
  return <div ref={cadre} className="absolute inset-0" />;
}
