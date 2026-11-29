// Contenu de l'itinéraire (barre de recherche d'itinéraire sous le bandeau du titre, ItineraireBar.jsx) : façon de se
// déplacer, départ et arrivée, trajet le plus court (durée, heure d'arrivée, étapes), prochains passages, trajet animé
// et billets pour les longues distances. Tout est calculé sans clé d'API et sans modèle d'IA.
import { useEffect, useRef, useState } from 'react';
// Importe les composants du kit d'interface (Tailwind CSS et Base UI).
import { Alert, Button, CircularProgress, IconButton, Tooltip } from '@/Fairing/kit';
import { fetchMetroNetwork, fetchMetroPassages, fetchMoonSites, fetchRoad, prefetchMetroNetwork } from '@/Computing/api';
// Façon de se déplacer (à pied et en transports, vélo ou trottinette, voiture ou moto) et trajet le plus court.
import { VEHICLES, planDeplacement } from '@/engines/metro/deplacement.js';
import { distKm } from '@/engines/metro/metro.routing.js';
import { lineLabel } from '@/engines/metro/metro.motion.js';
import { calcPassages, mergePassages, preparePatterns } from '@/engines/metro/metro.live.js';
// Trajet tracé sur la carte (globe de la Terre).
import { setRoute } from '@/engines/metro/route.store.js';
import { formatDuration, formatKm, isPoint, pointLabel } from '@/Engine/shared/lib/app/trajet';
import { SwapVertIcon } from '../../ui/icons.jsx';
import { BilletsView } from './BilletsView.jsx';
import { ItineraireView } from './ItineraireView.jsx';
import { PointPicker } from './PointPicker.jsx';

/** Délai entre un changement (départ, arrivée, façon de se déplacer) et le recalcul (ms). */
const RECALC_DELAY_MS = 500;
/** Au-delà de cette distance (km), les vols et trains sont proposés. */
const LONG_TRIP_KM = 80;
/** Terre ↔ Lune : durée des vols Apollo (≈ 3 jours). */
const MOON_FLIGHT_MIN = 3 * 24 * 60;

/** Façon de se déplacer retenue d'une visite à l'autre. */
const VEHICLE_KEY = 'gobai:trajet:vehicule';
const readVehicle = () => { try { const v = globalThis.localStorage?.getItem(VEHICLE_KEY); return VEHICLES.some((x) => x.id === v) ? v : 'aucun'; } catch { return 'aucun'; } };

/** Heure d'arrivée lisible (« 23 h 42 »), heure de l'appareil. */
const arrivalAt = (minutes) => {
  const d = new Date(Date.now() + minutes * 60_000);
  return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Pastille d'une étape : glyphe ou nom de la ligne, dans sa couleur. */
function StepBadge({ seg }) {
  if (seg.mode === 'metro') {
    return <span className="inline-flex items-center justify-center min-w-9 h-6 px-1.5 rounded-[7px] text-[12px] font-bold text-white" style={{ backgroundColor: seg.color || '#6a1b9a' }}>{lineLabel(seg.line)}</span>;
  }
  const glyph = { marche: '🚶', velo: '🚲', voiture: '🚗' }[seg.mode] ?? '•';
  return <span aria-hidden="true" className="inline-flex items-center justify-center w-9 h-6 text-[16px]">{glyph}</span>;
}

/** Étapes du trajet, en frise verticale : pastille, description, durée. */
function Timeline({ segments }) {
  return (
    <ol aria-label="Étapes du trajet" className="itin-steps">
      {segments.map((seg, i) => (
        <li key={`${seg.mode}-${i}`} className="itin-step" data-walk={seg.mode === 'marche' ? '' : undefined} style={{ '--step-color': seg.mode === 'metro' ? seg.color : undefined }}>
          <StepBadge seg={seg} />
          <div className="min-w-0 flex-1">
            <p className="t-body2 m-0 whitespace-normal">{seg.label || seg.modeLabel}</p>
            <p className="t-caption text-soft m-0 tabular-nums">{formatDuration(seg.minutes)}{seg.km ? ` · ${formatKm(seg.km)}` : ''}{seg.estimated ? ' · estimé' : ''}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * `open` : barre dépliée (calculs actifs) ; `autoFocus` : curseur dans le champ d'arrivée à l'ouverture.
 */
export function TrajetContent({ open, autoFocus = false }) {
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  const [moonSites, setMoonSites] = useState([]);
  // Façon de se déplacer : 'aucun' (à pied et en transports), 'leger' (vélo, trottinette), 'rapide' (voiture, moto).
  const [vehicle, setVehicle] = useState(readVehicle);
  useEffect(() => { try { globalThis.localStorage?.setItem(VEHICLE_KEY, vehicle); } catch { /* stockage refusé */ } }, [vehicle]);
  // Trajet : 'idle' | 'loading' | 'done' | 'error'.
  const [itin, setItin] = useState({ status: 'idle', data: null });
  // Prochains passages à la station de départ (calculés, et en direct si l'API RATP répond).
  const [passages, setPassages] = useState(null);
  // Trajet animé (2D/3D) déplié ou non.
  const [showMap, setShowMap] = useState(false);
  const ctrlRef = useRef(null);

  // Réseau des transports lu dès l'ouverture, pendant la saisie du départ et de l'arrivée.
  useEffect(() => { if (open && vehicle === 'aucun') prefetchMetroNetwork(); }, [open, vehicle]);
  // Sites Apollo : lus à l'ouverture.
  useEffect(() => {
    if (!open || moonSites.length) return undefined;
    const ctrl = new AbortController();
    fetchMoonSites(ctrl.signal).then((r) => setMoonSites(Array.isArray(r?.items) ? r.items : []), () => {});
    return () => ctrl.abort();
  }, [open, moonSites.length]);

  const ready = isPoint(a) && isPoint(b);
  const onEarth = ready && a.body === 'earth' && b.body === 'earth';
  const toMoon = ready && !onEarth;
  const crowKm = onEarth ? distKm(a, b) : 0;

  // Trajet le plus court pour la façon de se déplacer choisie (transports ou à pied, vélo, voiture).
  const plan = (va, vb, how) => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setItin({ status: 'loading', data: null });
    setPassages(null);
    const network = how === 'aucun' ? fetchMetroNetwork(ctrl.signal).catch(() => null) : Promise.resolve(null);
    network.then(async (net) => {
      const data = await planDeplacement(how, va, vb, { network: net, road: (profile) => fetchRoad(profile, va, vb, ctrl.signal), ms: Date.now() });
      if (ctrl.signal.aborted) return;
      setItin({ status: 'done', data });
      // Tracé sur la carte, caméra cadrée sur le trajet.
      setRoute(data, { focus: true });
      const board = data.segments.find((sg) => sg.mode === 'metro');
      if (net && board?.boardStation) {
        const sameLine = (it) => String(it.line).toLowerCase() === String(board.line).toLowerCase();
        const calc = calcPassages(preparePatterns(net), board.boardStation, Date.now(), { max: 12 }).filter(sameLine);
        if (calc.length) setPassages({ station: board.boardName, line: board.line, color: board.color, items: calc });
        fetchMetroPassages(board.boardStation, ctrl.signal).then((r) => {
          const live = (r?.items ?? []).filter(sameLine);
          if (live.length) setPassages({ station: board.boardName, line: board.line, color: board.color, items: mergePassages(live, calc) });
        }, () => {});
      }
    }).catch(() => { if (!ctrl.signal.aborted) setItin({ status: 'error', data: null }); });
  };

  // Recalcul automatique à chaque départ, arrivée ou façon de se déplacer (deux lieux de la Terre).
  const sig = onEarth ? `${a.lat},${a.lon}|${b.lat},${b.lon}|${vehicle}` : '';
  useEffect(() => {
    if (!sig) setRoute(null);
    if (!open || !sig) { ctrlRef.current?.abort(); setItin({ status: 'idle', data: null }); setPassages(null); return undefined; }
    const timer = setTimeout(() => plan(a, b, vehicle), RECALC_DELAY_MS);
    return () => clearTimeout(timer);
    // `a`, `b` et `vehicle` sont résumés par sig.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sig]);
  useEffect(() => () => ctrlRef.current?.abort(), []);

  const swap = () => { setA(b); setB(a); };
  const data = itin.data;
  const total = data ? data.segments.reduce((n, s) => n + (Number(s.minutes) || 0), 0) : 0;
  const totalKm = data ? data.segments.reduce((n, s) => n + (Number(s.km) || 0), 0) : 0;
  const current = VEHICLES.find((v) => v.id === vehicle);

  return (
    <div className="flex flex-col gap-3">
      {/* Façon de se déplacer : trois onglets, chacun avec son explication. */}
      <div role="radiogroup" aria-label="Comment vous déplacez-vous ?" className="itin-modes">
        {VEHICLES.map((v) => (
          <button
            key={v.id} type="button" role="radio" aria-checked={vehicle === v.id} title={v.hint}
            onClick={() => setVehicle(v.id)} className="itin-mode"
          >
            <span aria-hidden="true" className="text-[18px] leading-none">{v.glyph}</span>
            <span>{v.label}</span>
          </button>
        ))}
      </div>
      <span className="t-caption text-faint -mt-1.5 text-center">{current?.hint}</span>

      {/* Départ et arrivée, reliés par un trait, l'inversion à droite. */}
      <div className="itin-points">
        <div className="itin-rail" aria-hidden="true"><span className="itin-dot" /><span className="itin-line" /><span className="itin-pin" /></div>
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <PointPicker dense label="Départ" value={a} onChange={setA} moonSites={moonSites} />
          <PointPicker dense label="Arrivée" value={b} onChange={setB} moonSites={moonSites} autoFocus={autoFocus} />
        </div>
        <Tooltip title="Inverser le départ et l’arrivée">
          <span className="self-center">
            <IconButton onClick={swap} disabled={!a && !b} aria-label="Inverser le départ et l’arrivée" className="w-10 h-10"><SwapVertIcon /></IconButton>
          </span>
        </Tooltip>
      </div>

      {/* Résultat. */}
      <div role="status" aria-live="polite" className="flex flex-col gap-3">
        {!ready && <p className="t-body2 text-soft m-0">Choisissez un départ et une arrivée : le trajet le plus court se calcule tout seul.</p>}

        {toMoon && (
          <div className="itin-result">
            <p className="itin-total">≈ {formatDuration(MOON_FLIGHT_MIN)}</p>
            <p className="t-body2 text-soft m-0">{pointLabel(a)} → {pointLabel(b)} : environ 3 jours de vol entre la Terre et la Lune, comme les missions Apollo.</p>
          </div>
        )}

        {onEarth && itin.status === 'loading' && (
          <div className="flex flex-row gap-3 items-center"><CircularProgress size={20} /><p className="t-body2 m-0">Calcul du trajet le plus court…</p></div>
        )}
        {onEarth && itin.status === 'error' && (
          <Alert severity="warning" className="items-center">
            Le calcul du trajet a échoué.
            <Button size="small" onClick={() => plan(a, b, vehicle)} className="ml-2">Réessayer</Button>
          </Alert>
        )}

        {onEarth && data && itin.status === 'done' && (
          <div className="itin-result">
            <div className="flex flex-row items-end justify-between gap-2 flex-wrap">
              <p className="itin-total">{formatDuration(total)}</p>
              <p className="t-body2 text-soft m-0 tabular-nums">Arrivée vers {arrivalAt(total)} · {formatKm(totalKm)}</p>
            </div>
            {data.summary && <p className="t-caption text-soft m-0">{data.summary}</p>}
            <Timeline segments={data.segments} />

            {passages && (
              <div className="flex flex-col gap-1.5" aria-label="Prochains passages">
                <span className="t-caption text-soft">
                  Prochains passages à {passages.station} {passages.items.some((p) => !p.calc) ? '(en direct)' : '(calculés)'}
                </span>
                <div className="flex flex-row gap-1.5 flex-wrap">
                  {passages.items.slice(0, 4).map((p) => {
                    const m = Math.max(0, Math.round((Date.parse(p.at) - Date.now()) / 60000));
                    return (
                      <span key={`${p.line}${p.at}${p.destination}`} className="itin-chip">
                        <b className="tabular-nums">{p.calc ? '≈ ' : ''}{m} min</b>
                        <span className="truncate">{p.destination}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-row gap-2 flex-wrap">
              <Button variant="contained" size="small" onClick={() => setRoute(data, { focus: true })} className="min-h-9 normal-case">📍 Voir sur la carte</Button>
              <Button variant="outlined" size="small" onClick={() => setShowMap((v) => !v)} aria-expanded={showMap} className="min-h-9 normal-case">
                {showMap ? 'Masquer le trajet animé' : 'Trajet animé'}
              </Button>
              <Button variant="text" size="small" onClick={() => { setA(null); setB(null); setRoute(null); }} className="min-h-9 normal-case">Effacer</Button>
            </div>
            {showMap && <ItineraireView itinerary={{ ...data, summary: null }} />}
          </div>
        )}
      </div>

      {/* Longue distance : vols et trains, avec lien de réservation. */}
      {onEarth && crowKm >= LONG_TRIP_KM && <BilletsView a={a} b={b} />}
    </div>
  );
}
