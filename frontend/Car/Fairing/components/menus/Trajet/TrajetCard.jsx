// Carte d'un trajet de la liste (Trajet.jsx) : durée, heure d'arrivée, distance, écart avec le plus court et étapes
// en pastilles. La carte choisie se déplie : étapes détaillées, prochains passages, actions. Composants du kit
// (Tailwind CSS et Base UI), sans feuille de style propre.
import { useState } from 'react';
// Importe les composants du kit d'interface.
import { Button, Chip, ListItem, ListItemButton } from '@/Fairing/kit';
// Nom court d'une ligne (« M4 », « RER A »).
import { lineLabel } from '@/engines/metro/metro.motion.js';
// Mises en forme : heure d'arrivée, durée, distance, écart avec le plus court.
import { arrivalTime, formatDuration, formatKm, gapLabel } from '@/Engine/shared/lib/app/trajet';
// Trajet animé (carte 2D ou vue 3D), montré à la demande.
import { ItineraireView } from './ItineraireView.jsx';

/** Glyphe des moyens qui n'ont pas de ligne. */
const GLYPHS = { marche: '🚶', velo: '🚲', voiture: '🚗' };

/** Pastille d'une étape : nom de la ligne dans sa couleur, ou glyphe du moyen. */
function StepBadge({ seg }) {
  // Métro, RER, Transilien : le nom court de la ligne sur sa couleur.
  if (seg.mode === 'metro') {
    return <span className="inline-flex items-center justify-center flex-none min-w-9 h-6 px-1.5 rounded-[7px] text-[12px] font-bold text-white" style={{ backgroundColor: seg.color || '#6a1b9a' }}>{lineLabel(seg.line)}</span>;
  }
  // Marche, vélo, voiture : le glyphe.
  return <span aria-hidden="true" className="inline-flex items-center justify-center flex-none w-7 h-6 text-[16px]">{GLYPHS[seg.mode] ?? '•'}</span>;
// Fin de StepBadge.
}

/** Résumé d'un trajet en une ligne : les pastilles de ses étapes, séparées par un chevron. */
function StepStrip({ segments }) {
  // Rend la ligne (elle passe à la ligne si les étapes sont nombreuses).
  return (
    <div className="flex flex-row flex-wrap items-center gap-x-0.5 gap-y-1" aria-hidden="true">
      {/* Une pastille par étape, un chevron entre deux. */}
      {segments.map((seg, i) => (
        <span key={`${seg.mode}-${i}`} className="inline-flex items-center gap-0.5">
          {i > 0 && <span className="text-faint text-[13px]">›</span>}
          <StepBadge seg={seg} />
        </span>
      ))}
    {/* Fin de la ligne des pastilles. */}
    </div>
  );
// Fin de StepStrip.
}

/** Étapes détaillées, de haut en bas : pastille, description, durée et distance ; un trait relie deux étapes. */
function StepList({ segments }) {
  // Rend la liste ordonnée.
  return (
    <ol aria-label="Étapes du trajet" className="flex flex-col m-0 p-0 list-none">
      {/* Une ligne par étape. */}
      {segments.map((seg, i) => (
        <li key={`${seg.mode}-${i}`} className="relative flex flex-row items-start gap-2.5 py-1.5">
          {/* Trait vers l'étape suivante : couleur de la ligne, pointillé pour la marche. */}
          {i < segments.length - 1 && (
            <span
              aria-hidden="true"
              className={`absolute left-[17px] top-8 -bottom-1.5 w-0 border-l-[3px] ${seg.mode === 'marche' ? 'border-dotted' : 'border-solid'}`}
              style={{ borderLeftColor: seg.mode === 'metro' ? seg.color : 'var(--color-soft)' }}
            />
          )}
          {/* Pastille, dans une case de largeur fixe pour aligner les traits. */}
          <span className="inline-flex justify-center flex-none w-9"><StepBadge seg={seg} /></span>
          {/* Description, puis durée et distance. */}
          <div className="min-w-0 flex-1">
            <p className="t-body2 m-0 whitespace-normal">{seg.label || seg.modeLabel}</p>
            <p className="t-caption text-soft m-0 tabular-nums">{formatDuration(seg.minutes)}{seg.km ? ` · ${formatKm(seg.km)}` : ''}{seg.estimated ? ' · estimé' : ''}</p>
          </div>
        </li>
      ))}
    {/* Fin de la liste des étapes. */}
    </ol>
  );
// Fin de StepList.
}

/**
 * Une carte de la liste. `trajet` : le trajet (avec `totalMinutes` et `totalKm`) ; `rank` : son rang, 0 pour le plus
 * court ; `bestMinutes` : durée du plus court ; `selected` : carte choisie (dépliée, tracée sur la carte) ;
 * `onSelect` : clic sur la carte (elle est choisie, montrée sur la carte du monde, et la barre se replie) ; `onShow` : cadrer la carte du monde sur ce trajet ; `passages` : prochains
 * passages à la station de montée, ou null.
 */
export function TrajetCard({ trajet, rank, bestMinutes, selected, onSelect, onShow, passages }) {
  // État : vrai quand le trajet animé est montré.
  const [animated, setAnimated] = useState(false);
  // Écart avec le plus court : « Le plus court », « Même durée » ou « + 6 min ».
  const gap = gapLabel(rank, trajet.totalMinutes, bestMinutes);
  // Vrai si une étape est estimée à vol d'oiseau (serveur de trajets injoignable).
  const estimated = trajet.segments.some((s) => s.estimated);
  // Rend la carte.
  return (
    <ListItem disablePadding disableGutters className="block">
      {/* Carte : bordure, fond relevé ; la carte choisie a une bordure de la couleur principale. */}
      <div className={`flex flex-col rounded-[14px] border bg-raised overflow-hidden transition-colors ${selected ? 'border-primary' : 'border-line'}`}>
        {/* En-tête cliquable : rang, durée, arrivée, distance, écart, pastilles des étapes. */}
        <ListItemButton
          selected={selected} onClick={onSelect} aria-pressed={selected} aria-expanded={selected}
          aria-label={`Trajet ${rank + 1} : ${formatDuration(trajet.totalMinutes)}, ${formatKm(trajet.totalKm)}, ${gap}`}
          className="flex-col items-stretch gap-2 px-3 py-2.5 rounded-none min-h-11"
        >
          {/* Première ligne : rang et durée à gauche, écart à droite. */}
          <div className="flex flex-row items-center gap-2.5">
            {/* Rang dans la liste (1 = le plus court). */}
            <span aria-hidden="true" className="inline-flex items-center justify-center flex-none w-6 h-6 rounded-full bg-hover t-caption font-bold tabular-nums">{rank + 1}</span>
            {/* Durée en grand. */}
            <span className="text-[22px] font-extrabold leading-none tracking-[-0.02em] tabular-nums">{formatDuration(trajet.totalMinutes)}</span>
            {/* Écart avec le plus court, poussé à droite. */}
            <Chip size="small" label={gap} color={rank === 0 ? 'success' : 'default'} variant={rank === 0 ? 'filled' : 'outlined'} className="ml-auto flex-none" />
          </div>
          {/* Deuxième ligne : heure d'arrivée et distance. */}
          <span className="t-caption text-soft tabular-nums">Arrivée vers {arrivalTime(trajet.totalMinutes)} · {formatKm(trajet.totalKm)}{estimated ? ' · estimé à vol d’oiseau' : ''}</span>
          {/* Troisième ligne : les étapes en pastilles. */}
          <StepStrip segments={trajet.segments} />
        </ListItemButton>

        {/* Carte choisie : détail des étapes, prochains passages, actions. */}
        {selected && (
          <div className="flex flex-col gap-2.5 px-3 pb-3 pt-1 border-t border-line">
            {/* Étapes détaillées. */}
            <StepList segments={trajet.segments} />

            {/* Prochains passages à la station de montée (calculés par l'app). */}
            {passages && (
              <div className="flex flex-col gap-1.5" aria-label="Prochains passages">
                {/* Titre : la station. */}
                <span className="t-caption text-soft">Prochains passages à {passages.station} (calculés)</span>
                {/* Quatre passages au plus : minutes d'attente et destination. */}
                <div className="flex flex-row gap-1.5 flex-wrap">
                  {passages.items.slice(0, 4).map((p) => (
                    <Chip
                      key={`${p.line}${p.at}${p.destination}`} size="small" variant="outlined" className="max-w-full"
                      label={<span className="inline-flex items-center gap-1.5 min-w-0"><b className="tabular-nums">{p.calc ? '≈ ' : ''}{Math.max(0, Math.round((Date.parse(p.at) - Date.now()) / 60000))} min</b><span className="truncate">{p.destination}</span></span>}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Actions : cadrer la carte du monde sur le trajet, montrer ou masquer le trajet animé. */}
            <div className="flex flex-row gap-2 flex-wrap">
              <Button variant="contained" size="small" onClick={onShow} className="min-h-9 normal-case">Voir sur la carte</Button>
              <Button variant="outlined" size="small" onClick={() => setAnimated((v) => !v)} aria-expanded={animated} className="min-h-9 normal-case">
                {animated ? 'Masquer le trajet animé' : 'Trajet animé'}
              </Button>
            </div>
            {/* Trajet animé de la carte choisie. */}
            {animated && <ItineraireView itinerary={{ ...trajet, summary: null }} />}
          </div>
        )}
      {/* Fin de la carte. */}
      </div>
    </ListItem>
  );
// Fin de TrajetCard.
}
