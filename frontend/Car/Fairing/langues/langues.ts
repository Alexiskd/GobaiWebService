import { en } from './en.ts';   // textes anglais
import { fr } from './fr.ts';   // textes français

/** Langues dans lesquelles l'interface est écrite. */
export type Langue = 'fr' | 'en';

/** Textes de chaque langue. */
const traductions: Record<Langue, typeof fr> = { fr, en };

/** Langue de l'interface : la première langue du navigateur qui est traduite, l'anglais pour toute autre (ENF-31). */
export function choisirLangue(preferees: readonly string[]): Langue {
  for (const preferee of preferees) {   // dans l'ordre de préférence de l'utilisateur
    const code = preferee.toLowerCase().split('-')[0];   // « fr-CA » devient « fr »
    if (code === 'fr' || code === 'en') return code;     // première langue traduite
  }
  return 'en';                                           // aucune langue traduite : anglais
}

/** Date et heure telles que le bandeau les écrit : « 4 déc. 2026 · 11:20:00 » (charte graphique, p. 4). */
export function ecrireInstant(instant: Date, langue: Langue): string {
  const jour = instant.toLocaleDateString(langue, { day: 'numeric', month: 'short', year: 'numeric' });                         // « 4 déc. 2026 »
  const heure = instant.toLocaleTimeString(langue, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }); // « 11:20:00 », sur 24 heures
  return `${jour} · ${heure}`;                                                                                                   // les deux, séparés par un point médian
}

/** Langue de cette visite, lue une fois dans le navigateur. */
export const langue: Langue = choisirLangue(navigator.languages);

/** Textes de l'interface dans cette langue. */
export const textes = traductions[langue];
