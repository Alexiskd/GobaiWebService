// Contenu de l'itinéraire (barre de recherche d'itinéraire sous le bandeau du titre, ItineraireBar.jsx) : départ et
// arrivée, puis un onglet par moyen de se déplacer (transports et marche, vélo, voiture). Chaque onglet liste jusqu'à
// quatre trajets, du plus court en haut au plus long en bas ; le trajet choisi se déplie (étapes, prochains passages,
// trajet animé) et se trace sur la carte. Billets pour les longues distances. Sans clé d'API et sans modèle d'IA.
import { useEffect, useRef, useState } from 'react';
// Importe les composants du kit d'interface (Tailwind CSS et Base UI).
import { Alert, Button, IconButton, List, Skeleton, Tab, Tabs, Tooltip } from '@/Fairing/kit';
import { fetchMetroNetwork, fetchMoonSites, fetchRoad, prefetchMetroNetwork } from '@/Computing/api';
// Moyens de se déplacer et trajets de chacun, du plus court au plus long.
import { MAX_TRAJETS, VEHICLES, planTrajets } from '@/engines/metro/deplacement.js';
import { distKm } from '@/engines/metro/metro.routing.js';
import { calcPassages, preparePatterns } from '@/engines/metro/metro.live.js';
// Trajet tracé sur la carte (globe de la Terre).
import { setRoute } from '@/engines/metro/route.store.js';
import { formatDuration, isPoint, pointLabel } from '@/Engine/shared/lib/app/trajet';
import { SwapVertIcon } from '../../ui/icons.jsx';
import { BilletsView } from './BilletsView.jsx';
import { PointPicker } from './PointPicker.jsx';
import { TrajetCard } from './TrajetCard.jsx';

/** Délai entre un changement de départ ou d'arrivée et le recalcul (ms). */
const RECALC_DELAY_MS = 500;
/** Au-delà de cette distance (km), les vols et trains sont proposés. */
const LONG_TRIP_KM = 80;
/** Terre ↔ Lune : durée des vols Apollo (≈ 3 jours). */
const MOON_FLIGHT_MIN = 3 * 24 * 60;

/** Moyen de se déplacer retenu d'une visite à l'autre. */
const VEHICLE_KEY = 'gobai:trajet:vehicule';
const readVehicle = () => { try { const v = globalThis.localStorage?.getItem(VEHICLE_KEY); return VEHICLES.some((x) => x.id === v) ? v : 'aucun'; } catch { return 'aucun'; } };

/** Aucun résultat : chaque moyen attend son calcul. */
const emptyResults = (status) => Object.fromEntries(VEHICLES.map((v) => [v.id, { status, list: [] }]));
/** Trajet choisi dans chaque liste : le premier (le plus court). */
const firstChoices = () => Object.fromEntries(VEHICLES.map((v) => [v.id, 0]));

/** Prochains passages à la station de montée d'un trajet en transports, ou null (autre moyen, réseau absent). */
function passagesOf(network, trajet) {
  // Première étape en métro, RER ou Transilien.
  const board = trajet?.segments.find((sg) => sg.mode === 'metro');
  if (!network || !board?.boardStation) return null;
  // Passages calculés à cette station, pour la ligne empruntée.
  const sameLine = (it) => String(it.line).toLowerCase() === String(board.line).toLowerCase();
  const items = calcPassages(preparePatterns(network), board.boardStation, Date.now(), { max: 12 }).filter(sameLine);
  return items.length ? { station: board.boardName, line: board.line, color: board.color, items } : null;
// Fin de passagesOf.
}

/**
 * `open` : barre dépliée (calculs actifs) ; `autoFocus` : curseur dans le champ d'arrivée à l'ouverture ;
 * `onClose` : replie la barre (appelé au clic sur un trajet, pour laisser voir la carte).
 */
export function TrajetContent({ open, autoFocus = false, onClose }) {
  // États : départ et arrivée ({ body, lat, lon, name? } ou null).
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  // État : sites lunaires proposés dans les champs.
  const [moonSites, setMoonSites] = useState([]);
  // État : moyen de se déplacer montré (onglet), gardé d'une visite à l'autre.
  const [vehicle, setVehicle] = useState(readVehicle);
  useEffect(() => { try { globalThis.localStorage?.setItem(VEHICLE_KEY, vehicle); } catch { /* stockage refusé */ } }, [vehicle]);
  // État : trajets de chaque moyen ({ status: 'idle' | 'loading' | 'done' | 'error', list }).
  const [results, setResults] = useState(() => emptyResults('idle'));
  // État : rang du trajet choisi dans la liste de chaque moyen.
  const [choices, setChoices] = useState(firstChoices);
  // Références : annulation du calcul en cours, réseau des transports une fois lu.
  const ctrlRef = useRef(null);
  const networkRef = useRef(null);
  // Références : champs de saisie du départ et de l'arrivée (curseur passé de l'un à l'autre).
  const departRef = useRef(null);
  const arriveeRef = useRef(null);
  // Référence : départ et arrivée du dernier calcul lancé (barre repliée puis dépliée : pas de nouveau calcul).
  const plannedRef = useRef('');

  // Barre dépliée : le réseau des transports est lu en arrière-plan, pour un premier calcul rapide.
  useEffect(() => { if (open) prefetchMetroNetwork(); }, [open]);
  // Sites lunaires : lus une fois, à la première ouverture.
  useEffect(() => {
    if (!open || moonSites.length) return undefined;
    const ctrl = new AbortController();
    fetchMoonSites(ctrl.signal).then((r) => setMoonSites(Array.isArray(r?.items) ? r.items : []), () => {});
    return () => ctrl.abort();
  }, [open, moonSites.length]);

  // Deux points choisis ; tous deux sur la Terre ; sinon un trajet Terre ↔ Lune.
  const ready = isPoint(a) && isPoint(b);
  const onEarth = ready && a.body === 'earth' && b.body === 'earth';
  const toMoon = ready && !onEarth;
  const crowKm = onEarth ? distKm(a, b) : 0;

  // Calcule les trajets des trois moyens en même temps ; chaque liste s'affiche dès qu'elle est prête.
  const plan = (va, vb) => {
    // Annule le calcul précédent.
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setResults(emptyResults('loading'));
    setChoices(firstChoices());
    // Trajet(s) par la route d'un profil entre deux points (par défaut le départ et l'arrivée).
    const road = (profile, from = va, to = vb, n = 1) => fetchRoad(profile, from, to, ctrl.signal, n);
    // Réseau des transports : nécessaire au seul moyen « transports » ; sans lui, ce moyen propose la marche.
    const network = fetchMetroNetwork(ctrl.signal).catch(() => null);
    for (const v of VEHICLES) {
      // Le moyen « transports » attend le réseau ; les autres partent tout de suite.
      const net = v.id === 'aucun' ? network : Promise.resolve(null);
      net.then((n) => { if (n) networkRef.current = n; return planTrajets(v.id, va, vb, { network: n, road, ms: Date.now() }); })
        .then((list) => { if (!ctrl.signal.aborted) setResults((r) => ({ ...r, [v.id]: { status: 'done', list } })); })
        .catch(() => { if (!ctrl.signal.aborted) setResults((r) => ({ ...r, [v.id]: { status: 'error', list: [] } })); });
    }
  };

  // Recalcul automatique à chaque départ ou arrivée (deux lieux de la Terre).
  const sig = onEarth ? `${a.lat},${a.lon}|${b.lat},${b.lon}` : '';
  useEffect(() => {
    // Un point manque : calcul annulé, listes vidées (le tracé de la carte s'efface avec elles).
    if (!sig) { ctrlRef.current?.abort(); plannedRef.current = ''; setResults(emptyResults('idle')); return undefined; }
    // Barre repliée, ou trajets déjà calculés pour ces deux lieux : rien à faire, les listes et le tracé restent.
    if (!open || plannedRef.current === sig) return undefined;
    const timer = setTimeout(() => { plannedRef.current = sig; plan(a, b); }, RECALC_DELAY_MS);
    return () => clearTimeout(timer);
    // `a` et `b` sont résumés par sig.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sig]);
  // Fermeture du composant : calcul en cours annulé.
  useEffect(() => () => ctrlRef.current?.abort(), []);

  // Onglet « Transports » : retiré quand son calcul est fini et qu'aucun de ses trajets n'emprunte un métro, un RER ou
  // un train (hors réseau, ou marche seule) ; il reste montré pendant le calcul.
  const transit = results.aucun ?? { status: 'idle', list: [] };
  const noTransit = (transit.status === 'done' || transit.status === 'error') && !transit.list.some((it) => it.segments.some((s) => s.mode === 'metro'));
  const tabs = noTransit ? VEHICLES.filter((v) => v.id !== 'aucun') : VEHICLES;
  // Moyen montré : celui retenu, ou le premier onglet restant si le sien est retiré (le choix retenu n'est pas changé).
  const shown = tabs.some((v) => v.id === vehicle) ? vehicle : tabs[0].id;
  // Liste du moyen montré, et trajet choisi dans cette liste.
  const current = results[shown] ?? { status: 'idle', list: [] };
  const chosenRank = Math.min(choices[shown] ?? 0, Math.max(0, current.list.length - 1));
  const chosen = current.list[chosenRank] ?? null;
  // Le trajet choisi est tracé sur la carte, caméra cadrée dessus ; sans trajet, le tracé est effacé.
  useEffect(() => { setRoute(sig ? chosen : null, { focus: true }); }, [sig, chosen]);

  // Clic sur un trajet : il devient le trajet choisi, la carte se cadre dessus et la barre se replie pour la laisser
  // voir. Le départ, l'arrivée et les listes sont gardés : rouvrir la barre les retrouve tels quels.
  const pick = (trajet, rank) => {
    setChoices((c) => ({ ...c, [shown]: rank }));
    setRoute(trajet, { focus: true });
    onClose?.();
  };
  // Départ choisi : le curseur passe au champ d'arrivée s'il est encore vide (le clavier reste ouvert pour le taper) ;
  // sinon, et une fois l'arrivée choisie, le curseur est retiré : le clavier se referme et laisse voir les trajets.
  const afterDepart = () => { if (isPoint(b)) departRef.current?.blur(); else arriveeRef.current?.focus({ preventScroll: true }); };
  const afterArrivee = () => { arriveeRef.current?.blur(); };
  // Inverse le départ et l'arrivée.
  const swap = () => { setA(b); setB(a); };
  // Aide de l'onglet montré (« Marche, métro, RER, Transilien »…).
  const hint = VEHICLES.find((v) => v.id === shown)?.hint;

  // Rend le contenu.
  return (
    <div className="flex flex-col gap-3">
      {/* Départ et arrivée, reliés par un trait ; bouton d'inversion. */}
      <div className="itin-points">
        <div className="itin-rail" aria-hidden="true"><span className="itin-dot" /><span className="itin-line" /><span className="itin-pin" /></div>
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <PointPicker dense label="Départ" value={a} onChange={setA} moonSites={moonSites} fieldRef={departRef} onPicked={afterDepart} />
          <PointPicker dense label="Arrivée" value={b} onChange={setB} moonSites={moonSites} autoFocus={autoFocus} fieldRef={arriveeRef} onPicked={afterArrivee} />
        </div>
        <Tooltip title="Inverser le départ et l’arrivée">
          <span className="self-center">
            <IconButton onClick={swap} disabled={!a && !b} aria-label="Inverser le départ et l’arrivée" className="w-10 h-10"><SwapVertIcon /></IconButton>
          </span>
        </Tooltip>
      </div>

      {/* Aucun point ou un seul : consigne. */}
      {!ready && <p className="t-body2 text-soft m-0">Choisissez un départ et une arrivée : les trajets se calculent tout seuls, du plus court au plus long.</p>}

      {/* Terre ↔ Lune : durée d'un vol Apollo. */}
      {toMoon && (
        <div role="status" className="flex flex-col gap-1.5 p-3 rounded-[14px] border border-line bg-raised">
          <p className="m-0 text-[26px] font-extrabold leading-none tracking-[-0.02em] tabular-nums">≈ {formatDuration(MOON_FLIGHT_MIN)}</p>
          <p className="t-body2 text-soft m-0">{pointLabel(a)} → {pointLabel(b)} : environ 3 jours de vol entre la Terre et la Lune, comme les missions Apollo.</p>
        </div>
      )}

      {/* Deux lieux de la Terre : onglets des moyens, puis liste des trajets du moyen montré. */}
      {onEarth && (
        <>
          {/* Un onglet par moyen : glyphe, nom court et durée de son trajet le plus court. */}
          <Tabs value={shown} onChange={(e, v) => setVehicle(v)} aria-label="Moyen de se déplacer" className="border-b border-line">
            {tabs.map((v) => {
              // Trajet le plus court de ce moyen, s'il est calculé.
              const best = results[v.id]?.list[0];
              return (
                <Tab
                  key={v.id} value={v.id} id={`trajet-onglet-${v.id}`} aria-controls="trajet-liste" title={v.label}
                  className="flex-1 min-w-0 px-1 py-1.5"
                  label={(
                    <span className="flex flex-col items-center gap-0.5 min-w-0">
                      <span aria-hidden="true" className="text-[18px] leading-none">{v.glyph}</span>
                      <span className="text-[11.5px] leading-[1.15] truncate max-w-full">{v.short}</span>
                      <span className="t-caption font-bold tabular-nums text-ink">{best ? formatDuration(best.totalMinutes) : '—'}</span>
                    </span>
                  )}
                />
              );
            })}
          </Tabs>

          {/* Liste du moyen montré. Les changements sont annoncés aux lecteurs d'écran. */}
          <div id="trajet-liste" role="tabpanel" aria-labelledby={`trajet-onglet-${shown}`} aria-live="polite" aria-busy={current.status === 'loading'} className="flex flex-col gap-2">
            {/* Aide du moyen et règle de tri. */}
            <span className="t-caption text-faint">{hint} · du plus court au plus long</span>

            {/* Calcul en cours : quatre cartes en attente. */}
            {current.status !== 'done' && current.status !== 'error' && (
              <div className="flex flex-col gap-2" aria-label="Calcul des trajets">
                {Array.from({ length: MAX_TRAJETS }, (_, i) => <Skeleton key={i} variant="rectangular" height={78} className="rounded-[14px]" />)}
              </div>
            )}

            {/* Calcul échoué : message et nouvel essai. */}
            {current.status === 'error' && (
              <Alert severity="warning" className="items-center">
                Le calcul des trajets a échoué.
                <Button size="small" onClick={() => plan(a, b)} className="ml-2">Réessayer</Button>
              </Alert>
            )}

            {/* Trajets : le plus court en haut, le plus long en bas ; un seul déplié à la fois. */}
            {current.status === 'done' && (
              <List disablePadding component="ol" aria-label="Trajets, du plus court au plus long" className="flex flex-col gap-2 m-0 p-0 list-none">
                {current.list.map((trajet, i) => (
                  <TrajetCard
                    key={`${shown}-${i}-${Math.round(trajet.totalMinutes * 10)}`} trajet={trajet} rank={i} bestMinutes={current.list[0].totalMinutes}
                    selected={i === chosenRank} onSelect={() => pick(trajet, i)}
                    onShow={() => setRoute(trajet, { focus: true })}
                    passages={i === chosenRank ? passagesOf(networkRef.current, trajet) : null}
                  />
                ))}
              </List>
            )}

            {/* Moins de quatre trajets trouvés : dit clairement. */}
            {current.status === 'done' && current.list.length > 0 && current.list.length < MAX_TRAJETS && (
              <span className="t-caption text-faint">{current.list.length === 1 ? 'Un seul trajet trouvé' : `${current.list.length} trajets trouvés`} pour ce moyen entre ces deux lieux.</span>
            )}
            {/* Aucun trajet. */}
            {current.status === 'done' && current.list.length === 0 && <p className="t-body2 text-soft m-0">Aucun trajet trouvé pour ce moyen.</p>}

            {/* Efface le départ, l'arrivée et le tracé. */}
            <Button variant="text" size="small" onClick={() => { setA(null); setB(null); setRoute(null); }} className="self-start min-h-9 normal-case">Effacer</Button>
          </div>
        </>
      )}

      {/* Longue distance sur la Terre : vols et trains du jour. */}
      {onEarth && crowKm >= LONG_TRIP_KM && <BilletsView a={a} b={b} />}
    </div>
  );
// Fin de TrajetContent.
}
