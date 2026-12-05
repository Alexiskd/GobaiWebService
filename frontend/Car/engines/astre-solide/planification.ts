import { renderQuality } from '../render-quality/render-quality.module.ts';   // temps de dessin accordé

/** Dessins de tuiles en attente, dans l'ordre d'arrivée. */
const file: (() => void)[] = [];

/** Vrai quand une tranche de dessin est déjà prévue. */
let prevue = false;

/** Fait une tranche de dessins : au moins un, puis d'autres tant que le temps accordé par render-quality n'est pas dépassé. */
function tranche(): void {
  const fin = performance.now() + renderQuality.dessin;                 // fin de la tranche
  do file.shift()?.(); while (file.length > 0 && performance.now() < fin);   // un dessin au moins, puis tant qu'il reste du temps
  prevue = file.length > 0;                                             // encore des dessins : une autre tranche, après l'image suivante
  if (prevue) setTimeout(tranche, 0);                                   // le navigateur dessine l'image entre deux tranches
}

/**
 * Fait un dessin de tuile quand le fil principal a le temps (ENF-01, ENF-02) : les tuiles de la carte marine, des traits et
 * des rues se dessinent par tranches de quelques millisecondes, entre deux images, sans faire chuter la cadence.
 */
export function planifier<T>(dessin: () => T): Promise<T> {
  return new Promise((resoudre, rejeter) => {   // résultat rendu à la fin du dessin
    file.push(() => {   // dessin mis en file
      try {   // un dessin qui échoue n'arrête pas les suivants
        resoudre(dessin());                                             // dessin fait
      } catch (erreur) {   // dessin impossible
        rejeter(erreur);                                                // la tuile garde l'image de son parent
      }
    });
    if (prevue) return;                                                 // une tranche le prendra
    prevue = true;                                                      // tranche prévue
    setTimeout(tranche, 0);                                             // après le travail en cours
  });
}
