// Contenu de l'itinéraire : temps de trajet entre deux positions de la Terre ou de la Lune, itinéraire (modèle ou
// métro de Paris), prochains passages et billets. Affiché dans la barre de recherche d'itinéraire sous le bandeau du
// titre (ItineraireBar.jsx).
import { useEffect, useRef, useState } from 'react';
// Importe les composants du kit d'interface (Tailwind CSS et Base UI).
import { Alert, Button, Chip, CircularProgress, IconButton, Link, ToggleButton, ToggleButtonGroup, Tooltip } from '@/Fairing/kit';
import { computeItinerary, computeTrip, fetchMetroNetwork, fetchMetroPassages, fetchMoonSites, fetchRoad } from '@/Computing/api';
// Façon de se déplacer (à pied et en transports, vélo ou trottinette, voiture ou moto) et trajet le plus court.
import { VEHICLES, planDeplacement } from '@/engines/metro/deplacement.js';
import { lineLabel } from '@/engines/metro/metro.motion.js';
import { calcPassages, mergePassages, preparePatterns } from '@/engines/metro/metro.live.js';
import { PROVIDERS } from '@/Engine/shared/lib/app/assistantSession';
import { formatDuration, formatKm, isPoint, pointLabel, tripSignature } from '@/Engine/shared/lib/app/trajet';
import { useAssistantSession } from '@/Fairing/hooks/useAssistantSession';
import { RouteIcon, SwapVertIcon } from '../../ui/icons.jsx';
import { BilletsView } from './BilletsView.jsx';
import { ItineraireView } from './ItineraireView.jsx';
import { PointPicker } from './PointPicker.jsx';

/** Délai entre un changement de position et le recalcul automatique (ms) : évite un appel par touche ou par clic. */
const RECALC_DELAY_MS = 500;

/** Fournisseur de repli quand personne n'est connecté : le serveur ne s'en sert que pour le trajet fixé Terre ↔ Apollo. */
const DEFAULT_PROVIDER = 'claude';

/** Façon de se déplacer retenue d'une visite à l'autre. */
const VEHICLE_KEY = 'gobai:trajet:vehicule';
const readVehicle = () => { try { const v = globalThis.localStorage?.getItem(VEHICLE_KEY); return VEHICLES.some((x) => x.id === v) ? v : 'aucun'; } catch { return 'aucun'; } };

/** Message et action pour un refus du serveur ou du fournisseur. */
function describeError(error, session) {
  if (error?.code === 'invalid_key' && !session) {
    return { text: 'Ce trajet est calculé par votre modèle : connectez-vous avec votre clé Claude ou Mistral (bouton Assistant).', connect: true };
  }
  if (error?.code === 'invalid_key') return { text: error.message, connect: true };
  if (error?.code === 'billing') return { text: error.message, billingUrl: error.billingUrl };
  return { text: error?.message || 'Le calcul du trajet a échoué.' };
}

/**
 * Contenu de l'itinéraire (barre de recherche d'itinéraire). Le départ (A) et l'arrivée (B) se posent
 * sur la Terre (recherche, « Ma position ») ou sur la Lune (sites Apollo). Dès que les deux sont posés, et à chaque
 * changement, la durée est recalculée toute seule :
 *  - Terre → Lune : trajet au sol jusqu'au site de lancement le plus proche (estimé par le modèle), puis 3 jours de vol ;
 *  - Lune → Terre : 3 jours, fixés par le serveur ;
 *  - tout autre trajet : estimé par le modèle de l'utilisateur (Claude ou Mistral) avec sa clé, sans tracé.
 * `open` : barre dépliée (calculs actifs) ; `onClose` : la replie ; `onOpenAssistant` : ouvre la connexion de
 * l'assistant, où l'on saisit sa clé ; `autoFocus` : curseur dans le champ d'arrivée à l'ouverture.
 */
export function TrajetContent({ open, onClose, onOpenAssistant, autoFocus = false }) {
  const session = useAssistantSession();
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  const [moonSites, setMoonSites] = useState([]);
  // Calcul : 'idle' | 'loading' | 'done' | 'error', avec son résultat ou son erreur.
  const [trip, setTrip] = useState({ status: 'idle', data: null, error: null });
  // Recalcul demandé à la main (bouton « Recalculer ») : change la signature.
  const [nonce, setNonce] = useState(0);
  // Itinéraire demandé par le bouton « Itinéraire » : 'idle' | 'loading' | 'done' | 'error'.
  const [itin, setItin] = useState({ status: 'idle', data: null, error: null });
  // Prochains passages à la station de départ de l'itinéraire en métro : calculés, et en direct (RATP, sans clé) si possible.
  const [passages, setPassages] = useState(null);
  // Façon de se déplacer : 'aucun' (à pied et en transports), 'leger' (vélo, trottinette), 'rapide' (voiture, moto).
  const [vehicle, setVehicle] = useState(readVehicle);
  useEffect(() => { try { globalThis.localStorage?.setItem(VEHICLE_KEY, vehicle); } catch { /* stockage refusé */ } }, [vehicle]);
  const provider = session?.provider ?? DEFAULT_PROVIDER;
  const signature = tripSignature(a, b, provider);
  const apiKey = session?.key ?? '';

  // Sites Apollo : lus dans le backend à l'ouverture.
  useEffect(() => {
    if (!open || moonSites.length) return undefined;
    const ctrl = new AbortController();
    fetchMoonSites(ctrl.signal).then((r) => setMoonSites(Array.isArray(r?.items) ? r.items : []), () => {});
    return () => ctrl.abort();
  }, [open, moonSites.length]);

  // Recalcul automatique : à chaque nouveau départ, nouvelle arrivée ou nouvelle connexion.
  useEffect(() => {
    if (!open || !signature) { setTrip({ status: 'idle', data: null, error: null }); return undefined; }
    const ctrl = new AbortController();
    setTrip((t) => ({ status: 'loading', data: t.data, error: null }));
    const timer = setTimeout(() => {
      computeTrip(provider, apiKey, a, b, ctrl.signal).then(
        (data) => setTrip({ status: 'done', data, error: null }),
        (error) => { if (error?.name !== 'AbortError') setTrip({ status: 'error', data: null, error }); },
      );
    }, RECALC_DELAY_MS);
    return () => { clearTimeout(timer); ctrl.abort(); };
    // `a`, `b` et le fournisseur sont résumés par la signature ; la clé relance après une connexion ; `nonce` relance à la demande.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, signature, apiKey, nonce]);

  // Un autre départ, une autre arrivée ou une autre connexion : l'itinéraire affiché n'est plus le bon.
  useEffect(() => { setItin({ status: 'idle', data: null, error: null }); setPassages(null); }, [signature]);
  // Fenêtre fermée : requête d'itinéraire abandonnée.
  const itinCtrl = useRef(null);
  useEffect(() => { if (!open) { itinCtrl.current?.abort(); setItin({ status: 'idle', data: null, error: null }); } }, [open]);

  // Itinéraire : le modèle de l'utilisateur le découpe en étapes (un moyen de locomotion chacune), que les moteurs modélisent.
  const planItinerary = () => {
    itinCtrl.current?.abort();
    const ctrl = new AbortController();
    itinCtrl.current = ctrl;
    setItin({ status: 'loading', data: null, error: null });
    computeItinerary(provider, apiKey, a, b, ctrl.signal).then(
      (data) => setItin({ status: 'done', data, error: null }),
      (error) => { if (error?.name !== 'AbortError') setItin({ status: 'error', data: null, error }); },
    );
  };

  // Trajet le plus court pour la façon de se déplacer choisie, calculé ici sans clé : transports (métro, RER,
  // Transilien) ou à pied ; vélo ou trottinette ; voiture ou moto (trajets par la route : OSRM, via le serveur).
  const planLocal = (va, vb, how) => {
    itinCtrl.current?.abort();
    const ctrl = new AbortController();
    itinCtrl.current = ctrl;
    setItin({ status: 'loading', data: null, error: null });
    setPassages(null);
    const network = how === 'aucun' ? fetchMetroNetwork(ctrl.signal).catch(() => null) : Promise.resolve(null);
    network.then(async (net) => {
      const data = await planDeplacement(how, va, vb, { network: net, road: (profile) => fetchRoad(profile, va, vb, ctrl.signal), ms: Date.now() });
      if (ctrl.signal.aborted) return;
      setItin({ status: 'done', data, error: null });
      // Prochains passages au départ, pour la ligne à prendre : calculés tout de suite, puis en direct si l'API RATP
      // (sans clé) répond.
      const board = data.segments.find((sg) => sg.mode === 'metro');
      if (net && board?.boardStation) {
        const sameLine = (it) => String(it.line).toLowerCase() === String(board.line).toLowerCase();
        const calc = calcPassages(preparePatterns(net), board.boardStation, Date.now(), { max: 12 }).filter(sameLine);
        if (calc.length) setPassages({ station: board.boardName, items: calc });
        fetchMetroPassages(board.boardStation, ctrl.signal).then((r) => {
          const live = (r?.items ?? []).filter(sameLine);
          if (live.length) setPassages({ station: board.boardName, items: mergePassages(live, calc) });
        }, () => {});
      }
    }).catch((error) => { if (error?.name !== 'AbortError' && !ctrl.signal.aborted) setItin({ status: 'error', data: null, error: { message: 'Le calcul du trajet a échoué.' } }); });
  };

  // Recalcul automatique du trajet local : à chaque départ, arrivée ou façon de se déplacer (deux lieux de la Terre).
  const localSig = isPoint(a) && isPoint(b) && a.body === 'earth' && b.body === 'earth' ? `${a.lat},${a.lon}|${b.lat},${b.lon}|${vehicle}` : '';
  useEffect(() => {
    if (!open || !localSig) return undefined;
    const timer = setTimeout(() => planLocal(a, b, vehicle), RECALC_DELAY_MS);
    return () => clearTimeout(timer);
    // `a`, `b` et `vehicle` sont résumés par localSig.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, localSig]);

  const swap = () => { setA(b); setB(a); };
  const ready = isPoint(a) && isPoint(b);
  const data = trip.data;
  const failure = trip.status === 'error' ? describeError(trip.error, session) : null;
  // L'itinéraire n'existe qu'entre deux lieux de la Terre.
  const onEarth = ready && a.body === 'earth' && b.body === 'earth';
  const itinFailure = itin.status === 'error' ? describeError(itin.error, session) : null;

  return (
        <div className="flex flex-col gap-3">
          {/* Départ et arrivée, l'un sous l'autre, avec l'inversion à droite. */}
          <div className="flex flex-row gap-2 items-center">
            <div className="flex-1 min-w-0 flex flex-col gap-2">
              <PointPicker dense label="Départ" value={a} onChange={setA} moonSites={moonSites} />
              <PointPicker dense label="Arrivée" value={b} onChange={setB} moonSites={moonSites} autoFocus={autoFocus} />
            </div>
            <Tooltip title="Inverser le départ et l’arrivée">
              <span>
                <IconButton onClick={swap} disabled={!a && !b} aria-label="Inverser le départ et l’arrivée" className="w-11 h-11"><SwapVertIcon /></IconButton>
              </span>
            </Tooltip>
          </div>

          {/* Façon de se déplacer : trois choix, chacun avec son explication. */}
          <div role="group" aria-label="Comment vous déplacez-vous ?" className="flex flex-col gap-1">
            <span className="t-caption text-soft">Comment vous déplacez-vous ?</span>
            <ToggleButtonGroup exclusive size="small" value={vehicle} onChange={(_, v) => { if (v) setVehicle(v); }} aria-label="Comment vous déplacez-vous ?" className="w-full">
              {VEHICLES.map((v) => (
                <ToggleButton key={v.id} value={v.id} title={v.hint} aria-label={`${v.label} — ${v.hint}`} className="flex-1 min-h-11 px-1 normal-case flex flex-col gap-0 leading-tight">
                  <span aria-hidden="true" className="text-[18px] leading-none">{v.glyph}</span>
                  <span className="text-[11.5px] font-semibold">{v.label}</span>
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <span className="t-caption text-faint">{VEHICLES.find((v) => v.id === vehicle)?.hint}</span>
          </div>

          <div role="status" aria-live="polite" className="p-3 border border-line rounded-[14px]">
            {!ready && (
              <p className="t-body2 text-soft">
                Choisissez un départ et une arrivée : la durée se calcule toute seule. Terre → Lune : trajet jusqu’au site de lancement le plus proche, puis 3 jours de vol.
              </p>
            )}
            {ready && trip.status === 'loading' && !data && (
              <div className="flex flex-row gap-3 items-center">
                <CircularProgress size={20} /><p className="t-body2">Calcul du trajet…</p>
              </div>
            )}
            {ready && data && !failure && (
              <div className={`flex flex-col gap-2 ${trip.status === 'loading' ? 'opacity-50' : 'opacity-100'} [transition:opacity_150ms]`}>
                <span className="t-caption text-soft">{pointLabel(a)} → {pointLabel(b)}</span>
                <p className="t-body1 text-[32px] font-bold leading-[1.1] tabular-nums">{formatDuration(data.durationMinutes)}</p>
                <div className="flex flex-row gap-2 flex-wrap gap-y-1">
                  <Chip size="small" color={data.source === 'fixe' ? 'default' : 'primary'} variant="outlined"
                    label={data.source === 'fixe' ? (data.legs ? 'Vol fixe : 3 j' : 'Valeur fixe Apollo') : `Calculé par ${PROVIDERS[data.provider]?.label ?? 'votre modèle'}`} />
                  {data.mode && <Chip size="small" variant="outlined" label={data.mode} />}
                  <Chip size="small" variant="outlined" label={data.distanceKind === 'terre-lune' ? `≈ ${formatKm(data.distanceKm)} (moyenne Terre–Lune)` : formatKm(data.distanceKm)} />
                </div>
                {data.legs?.length > 0 && (
                  <ul aria-label="Étapes du trajet" className="flex flex-col gap-1 m-0 p-0 list-none">
                    {data.legs.map((leg) => (
                      <li key={leg.kind} className="flex flex-row gap-2 justify-between">
                        <p className="t-body2">{leg.label}</p>
                        <p className="t-body2 font-semibold tabular-nums whitespace-nowrap">{formatDuration(leg.minutes)}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {data.summary && <p className="t-body2 text-soft">{data.summary}</p>}
                {data.needsKey && onOpenAssistant && (
                  <Button onClick={() => { onClose(); onOpenAssistant(); }} className="min-h-11 normal-case self-start">Connecter ma clé pour ajouter le trajet au sol</Button>
                )}
              </div>
            )}
            {failure && (
              <div className="flex flex-col gap-2">
                <Alert severity="warning" className="items-center">{failure.text}</Alert>
                <div className="flex flex-row gap-2 flex-wrap gap-y-2">
                  {failure.connect && onOpenAssistant && <Button onClick={() => { onClose(); onOpenAssistant(); }} className="min-h-11 normal-case">Me connecter avec ma clé</Button>}
                  {failure.billingUrl && <Link href={failure.billingUrl} target="_blank" rel="noopener noreferrer" className="self-center">Ajouter un moyen de paiement</Link>}
                  {!failure.connect && !failure.billingUrl && <Button onClick={() => setNonce((n) => n + 1)} className="min-h-11 normal-case">Recalculer</Button>}
                </div>
              </div>
            )}
          </div>

          {/* Itinéraire : étapes par moyen de locomotion, modélisées en 3D (véhicules volants) ou en 2D (au sol). */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-row gap-2 flex-wrap">
              <Button
                variant="outlined" startIcon={<RouteIcon />} onClick={planItinerary} disabled={!onEarth || itin.status === 'loading'}
                className="min-h-11 normal-case"
              >
                {itin.status === 'loading' ? 'Calcul de l’itinéraire…' : 'Itinéraire par l’IA'}
              </Button>
              {/* Trajet le plus court pour la façon de se déplacer choisie (recalculé tout seul), sans clé. */}
              <Button variant="outlined" onClick={() => planLocal(a, b, vehicle)} disabled={!onEarth || itin.status === 'loading'} className="min-h-11 normal-case" aria-label="Recalculer le trajet le plus court">
                {VEHICLES.find((v) => v.id === vehicle)?.glyph} Trajet le plus court
              </Button>
            </div>
            {ready && !onEarth && <span className="t-caption text-soft">L’itinéraire est disponible entre deux lieux de la Terre.</span>}
            {itin.status === 'loading' && <div className="flex flex-row gap-3 items-center"><CircularProgress size={20} /><p className="t-body2">Calcul du trajet…</p></div>}
            {itinFailure && (
              <Alert severity="warning" className="items-center">
                {itinFailure.text}
                {itinFailure.connect && onOpenAssistant && <Button size="small" onClick={() => { onClose(); onOpenAssistant(); }} className="ml-2">Me connecter</Button>}
                {itinFailure.billingUrl && <Link href={itinFailure.billingUrl} target="_blank" rel="noopener noreferrer" className="ml-2">Ajouter un moyen de paiement</Link>}
              </Alert>
            )}
            {passages && (
              <div className="flex flex-row gap-1.5 flex-wrap items-center" aria-label="Prochains passages">
                <span className="t-caption text-soft">Prochains passages à {passages.station} ({passages.items.some((p) => !p.calc) ? 'en direct' : 'calculés'}) :</span>
                {passages.items.slice(0, 4).map((p) => (
                  <Chip key={`${p.line}${p.at}${p.destination}`} size="small" variant="outlined"
                    label={`${p.line ? `${lineLabel(p.line)} · ` : ''}${p.calc ? '≈ ' : ''}${Math.max(0, Math.round((Date.parse(p.at) - Date.now()) / 60000))} min · ${p.destination}`} />
                ))}
              </div>
            )}
            {itin.data && <ItineraireView itinerary={itin.data} />}
            {/* Vols et billets de train du trajet, avec un lien de réservation par proposition. */}
            {onEarth && <BilletsView a={a} b={b} />}
          </div>

          <span className="t-caption text-soft">
            {session
              ? `Les trajets hors Apollo sont recalculés automatiquement par ${PROVIDERS[provider]?.label ?? 'votre modèle'}, avec votre clé : elle reste dans ce navigateur.`
              : 'Les trajets hors Apollo sont calculés par votre modèle Claude ou Mistral : connectez-vous avec votre clé depuis le bouton Assistant.'}
          </span>
        </div>
  );
}
