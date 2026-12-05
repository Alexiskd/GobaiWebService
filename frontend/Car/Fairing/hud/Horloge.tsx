import { useEffect, useState } from 'react';                     // état et cycle de vie de React
import { ecrireInstant, langue } from '../langues/langues.ts';   // écriture de la date dans la langue de la visite

/** Date et heure locales du bandeau, remises à jour à chaque seconde. */
export function Horloge() {
  const [instant, regler] = useState(() => new Date());          // instant affiché
  useEffect(() => {   // démarre l'horloge quand le bandeau est à l'écran
    let minuterie = 0;                                           // minuterie du prochain battement
    const battre = (): void => {   // un battement par seconde
      const maintenant = new Date();                             // heure de l'appareil
      regler(maintenant);                                        // affiche la nouvelle seconde
      minuterie = window.setTimeout(battre, 1000 - maintenant.getMilliseconds());   // prochain battement au début de la seconde suivante
    };
    battre();                                                    // premier battement
    return () => window.clearTimeout(minuterie);                 // arrête l'horloge avec le bandeau
  }, []);
  return (
    // gris doux, chiffres de même largeur pour que la ligne ne bouge pas d'une seconde à l'autre
    <time className="t-body2 leading-[1.125rem] whitespace-nowrap text-soft tabular-nums" dateTime={instant.toISOString()}>
      {/* « 4 déc. 2026 · 11:20:00 » */}
      {ecrireInstant(instant, langue)}
    </time>
  );
}
