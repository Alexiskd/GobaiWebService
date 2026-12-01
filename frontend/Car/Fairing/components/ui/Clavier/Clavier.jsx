// Clavier intégré à l'app, pour téléphone : il s'ouvre en bas de l'écran quand un champ de l'itinéraire ou de
// l'assistant reçoit le curseur, à la place du clavier du téléphone. Couleurs de l'app (thème jour ou nuit),
// disposition de la langue de l'interface (AZERTY, QWERTY, QWERTZ, cyrillique, grec, arabe, hébreu, devanagari),
// majuscule automatique, variantes accentuées à l'appui long, chiffres et signes. Monté une seule fois (SolarScene).
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
// Rendu dans le corps de la page : le clavier passe devant toute l'interface.
import { createPortal } from 'react-dom';
import { useMediaQuery } from '@/Fairing/kit';
import { columnsOf, hasShift, latinFallback, layoutFor, rowsOf, skinFor, variantsOf } from './clavier.layouts.js';
import { capitalAt, eraseIn, pressEnter, typeInto } from './clavier.edit.js';
import { closeClavier, getClavier, openClavier, setClavierHeight, subscribeClavier } from './clavier.store.js';
import { CLAVIER_FIELDS, CLAVIER_QUERY, useInterfaceLang } from './useClavier.js';

/** Durée d'appui (ms) qui ouvre les variantes d'une lettre. */
const LONG_PRESS_MS = 380;
/** Effacement maintenu : délai avant la répétition, puis intervalle entre deux effacements (ms). */
const ERASE_DELAY_MS = 420;
const ERASE_EVERY_MS = 70;
/** Délai (ms) avant de fermer le clavier quand le champ perd le curseur (une touche le lui rend aussitôt). */
const CLOSE_DELAY_MS = 150;

/** Empêche une touche de prendre le curseur au champ. */
const keepFocus = (e) => e.preventDefault();

/**
 * Classes communes des touches. La taille vient des proportions du clavier de l'appareil (variables CSS posées sur le
 * clavier : --kh hauteur, --kr arrondi, --kf taille des lettres) ; seules les couleurs sont celles de l'app.
 */
const KEY = 'g-base min-w-0 h-[var(--kh)] rounded-[var(--kr)] inline-flex items-center justify-center select-none [touch-action:manipulation] [-webkit-tap-highlight-color:transparent] [box-shadow:0_1px_0_rgba(0,0,0,0.35)] transition-colors duration-75';
/** Touche de lettre (largeur d'une colonne), touche de fonction, touche principale (Entrée). */
const KEY_LETTER = `${KEY} bg-raised text-ink text-[length:var(--kf)] active:bg-selected`;
const KEY_ACTION = `${KEY} bg-hover text-ink text-[16px] font-medium active:bg-selected`;
const KEY_MAIN = `${KEY} bg-primary text-on-primary text-[17px] font-semibold active:opacity-80`;
/** Largeur d'une touche de lettre : une colonne du clavier (--kw, calculée d'après le nombre de colonnes). */
const COL = 'flex-[0_0_var(--kw)]';

/** Proportions de l'appareil : iPhone, ou Android. Un iPad se présente parfois comme un Mac tactile. */
function deviceSkin() {
  const nav = typeof navigator === 'undefined' ? null : navigator;
  const touchMac = Boolean(nav) && /Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1;
  return skinFor(touchMac ? 'iPad' : nav?.userAgent ?? '');
// Fin de deviceSkin.
}

/** Nom de la langue dans cette langue (« français », « English », « العربية »), pour la barre d'espace. */
function autonym(lang) {
  try { return new Intl.DisplayNames([lang], { type: 'language' }).of(lang) || lang; } catch { return lang; }
// Fin de autonym.
}

/**
 * Le clavier affiché. `target` : champ en cours de saisie ; `lang` : langue de l'interface ; `main` : sa disposition.
 */
function ClavierPanel({ target, lang, main }) {
  // États : page (lettres, chiffres, signes), majuscules ('off', 'once' pour une lettre, 'lock' verrouillées),
  // disposition latine d'appoint (langue à autre écriture), variantes ouvertes par un appui long.
  const [page, setPage] = useState('letters');
  const [shift, setShift] = useState('off');
  const [latin, setLatin] = useState(false);
  const [variants, setVariants] = useState(null);
  // Références : le clavier (mesure de sa hauteur), minuteries de l'appui long et de l'effacement maintenu.
  const rootRef = useRef(null);
  const holdRef = useRef({ timer: 0, fired: false });
  const eraseRef = useRef({ delay: 0, every: 0 });

  // Disposition utilisée : celle de la langue, ou la latine d'appoint.
  const layout = latin ? latinFallback(lang) : main;
  const rows = rowsOf(layout, page, shift !== 'off');
  // Proportions du clavier de l'appareil, et nombre de colonnes de la disposition.
  const skin = useMemo(deviceSkin, []);
  const columns = columnsOf(layout, page);

  // Hauteur du clavier, publiée pour que le reste de l'interface remonte au-dessus de lui.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const measure = () => setClavierHeight(el.offsetHeight);
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  // Majuscule automatique à l'ouverture du clavier et après chaque changement de champ ou de disposition.
  const autoShift = () => setShift((s) => (s === 'lock' ? s : layout.cased && target.autocapitalize !== 'none' && target.autocapitalize !== 'off' && capitalAt(target) ? 'once' : layout.cased ? 'off' : s));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { autoShift(); }, [target, layout]);

  // Le champ a disparu de la page ou n'a plus le curseur depuis deux contrôles (fenêtre repliée) : clavier fermé.
  useEffect(() => {
    let misses = 0;
    const id = setInterval(() => {
      misses = target.isConnected && document.activeElement === target ? 0 : misses + 1;
      if (misses >= 2) closeClavier();
    }, 400);
    return () => clearInterval(id);
  }, [target]);

  // Fermeture du clavier : minuteries arrêtées.
  useEffect(() => () => { clearTimeout(holdRef.current.timer); clearTimeout(eraseRef.current.delay); clearInterval(eraseRef.current.every); }, []);

  // Rend le curseur au champ si une touche le lui a pris.
  const focusTarget = () => { if (document.activeElement !== target) target.focus({ preventScroll: true }); };

  // Tape un caractère : écrit dans le champ, referme les variantes, règle les majuscules.
  const type = (text) => {
    focusTarget();
    typeInto(target, text);
    setVariants(null);
    // Écriture sans majuscules : la seconde page de lettres se referme après une lettre.
    if (!layout.cased && shift === 'once') setShift('off');
    else autoShift();
  };

  // Appui sur une touche de lettre : une minuterie ouvre ses variantes si l'appui dure.
  const holdStart = (key) => {
    clearTimeout(holdRef.current.timer);
    holdRef.current.fired = false;
    const list = page === 'letters' ? variantsOf(layout, key) : [];
    if (!list.length) return;
    holdRef.current.timer = setTimeout(() => { holdRef.current.fired = true; setVariants({ key, list }); }, LONG_PRESS_MS);
  };
  const holdEnd = () => clearTimeout(holdRef.current.timer);
  // Relâchement sur la touche : la lettre est tapée, sauf si l'appui long a ouvert les variantes.
  const tap = (key) => { if (holdRef.current.fired) { holdRef.current.fired = false; return; } type(key); };

  // Effacement : une fois à l'appui, puis en continu tant que la touche reste enfoncée.
  const erase = () => { focusTarget(); eraseIn(target); setVariants(null); autoShift(); };
  const eraseStop = () => { clearTimeout(eraseRef.current.delay); clearInterval(eraseRef.current.every); };
  const eraseStart = (e) => {
    keepFocus(e);
    eraseStop();
    erase();
    eraseRef.current.delay = setTimeout(() => { eraseRef.current.every = setInterval(erase, ERASE_EVERY_MS); }, ERASE_DELAY_MS);
  };

  // Touche ⇧ : une lettre en majuscule, puis verrouillage, puis retour aux minuscules (ou seconde page de lettres).
  const nextShift = () => setShift((s) => (layout.cased ? (s === 'off' ? 'once' : s === 'once' ? 'lock' : 'off') : s === 'off' ? 'once' : 'off'));
  // Touche de page : lettres ↔ chiffres ; sur les chiffres, la touche de gauche mène aux signes rares et en revient.
  const togglePage = () => { setVariants(null); setPage((p) => (p === 'letters' ? 'symbols' : 'letters')); };
  const toggleSymbols = () => setPage((p) => (p === 'symbols' ? 'symbols2' : 'symbols'));
  // Entrée : le champ la reçoit (envoi du message, choix de la suggestion).
  const enter = () => { focusTarget(); pressEnter(target); setVariants(null); autoShift(); };
  // Ferme le clavier en retirant le curseur du champ.
  const hide = () => { target.blur(); closeClavier(); };

  // Variables CSS des proportions : hauteur, arrondi et taille des lettres ; largeur d'une colonne = la largeur du
  // clavier moins les espaces, divisée par le nombre de colonnes (comme sur le clavier de l'appareil).
  const vars = {
    '--kh': skin.keyH, '--kr': `${skin.radius}px`, '--kf': skin.font, '--kg': `${skin.colGap}px`,
    '--kw': `calc((100% - ${(columns - 1) * skin.colGap}px) / ${columns})`,
    rowGap: `${skin.rowGap}px`, paddingTop: `${skin.top}px`,
    paddingBottom: `calc(var(--safe-bottom, env(safe-area-inset-bottom, 0px)) + ${skin.bottom}px)`,
    paddingLeft: `calc(var(--safe-left, env(safe-area-inset-left, 0px)) + ${skin.side}px)`,
    paddingRight: `calc(var(--safe-right, env(safe-area-inset-right, 0px)) + ${skin.side}px)`,
  };
  // Largeur des touches ⇧ et ⌫ : `wide` colonnes au plus, moins s'il manque de place (rangée de lettres longue).
  const wide = { flex: '1 1 0', maxWidth: `calc(var(--kw) * ${skin.wide})` };

  // Rend le clavier.
  return (
    <div
      ref={rootRef} role="group" aria-label="Clavier" dir="ltr" data-hud="clavier" data-skin={skin.id} data-no-drag=""
      onMouseDown={keepFocus} onPointerDown={keepFocus} onContextMenu={keepFocus}
      className="fixed left-0 right-0 bottom-0 z-[1250] box-border flex flex-col bg-panel text-ink border-t border-edge [box-shadow:0_-10px_28px_rgba(0,0,0,0.45)] select-none"
      style={vars}
    >
      {/* Variantes de la lettre appuyée longuement : une touche par variante, puis une touche pour refermer. */}
      {variants && (
        <div className="flex flex-row justify-center gap-[var(--kg)]" role="group" aria-label="Variantes de la lettre">
          {variants.list.map((v) => (
            <button key={v} type="button" tabIndex={-1} translate="no" onClick={() => type(v)} className={`${KEY_LETTER} ${COL} border border-primary`}>{v}</button>
          ))}
          <button type="button" tabIndex={-1} onClick={() => setVariants(null)} aria-label="Fermer les variantes" className={`${KEY_ACTION} ${COL}`}>×</button>
        </div>
      )}

      {/* Les trois rangées de caractères. Chaque lettre a la largeur d'une colonne : une rangée plus courte est
          centrée (la deuxième rangée est donc rentrée d'une demi-touche, comme sur l'appareil). La troisième porte
          ⇧ à gauche et l'effacement à droite, séparés des lettres par l'espace qui reste. */}
      {rows.map((row, r) => (
        <div key={`${page}-${r}`} className="flex flex-row justify-center gap-[var(--kg)]">
          {/* Touche ⇧ (lettres) ou bascule vers les signes rares (chiffres). */}
          {r === 2 && page === 'letters' && hasShift(layout) && (
            <button type="button" tabIndex={-1} onClick={nextShift} aria-label={layout.cased ? 'Majuscules' : 'Autres lettres'} aria-pressed={shift !== 'off'} className={`${shift === 'off' ? KEY_ACTION : KEY_MAIN} text-[19px]`} style={wide}>
              {shift === 'lock' ? '⇪' : '⇧'}
            </button>
          )}
          {r === 2 && page !== 'letters' && (
            <button type="button" tabIndex={-1} translate="no" onClick={toggleSymbols} aria-label="Autres signes" className={`${KEY_ACTION} text-[14px]`} style={wide}>{page === 'symbols' ? '#+=' : '123'}</button>
          )}
          {/* Les caractères de la rangée : jamais traduits. Sur la troisième, ils restent centrés entre ⇧ et ⌫. */}
          {row.map((key, i) => (
            <button
              key={key} type="button" tabIndex={-1} translate="no"
              className={`${KEY_LETTER} ${COL} ${r === 2 && i === 0 ? 'ml-auto' : ''} ${r === 2 && i === row.length - 1 ? 'mr-auto' : ''}`}
              style={{ fontWeight: skin.weight }}
              onPointerDown={(e) => { keepFocus(e); holdStart(key); }} onPointerUp={holdEnd} onPointerLeave={holdEnd} onPointerCancel={holdEnd}
              onClick={() => tap(key)}
            >
              {key}
            </button>
          ))}
          {/* Effacement, maintenu pour effacer en continu. */}
          {r === 2 && (
            <button
              type="button" tabIndex={-1} aria-label="Effacer" className={`${KEY_ACTION} text-[19px]`} style={wide}
              onPointerDown={eraseStart} onPointerUp={eraseStop} onPointerLeave={eraseStop} onPointerCancel={eraseStop}
            >
              ⌫
            </button>
          )}
        </div>
      ))}

      {/* Dernière rangée, aux largeurs de l'appareil : page des chiffres, alphabet latin d'appoint, (virgule), espace,
          (point), fermeture du clavier, Entrée. */}
      <div className="flex flex-row gap-[var(--kg)]">
        <button type="button" tabIndex={-1} translate="no" onClick={togglePage} aria-label={page === 'letters' ? 'Chiffres et signes' : 'Lettres'} className={`${KEY_ACTION} text-[15px]`} style={{ flex: `0 0 calc(var(--kw) * ${skin.page})` }}>{page === 'letters' ? '123' : 'ABC'}</button>
        {/* Langue à autre écriture : bascule vers l'alphabet latin et retour. */}
        {main.script !== 'Latn' && (
          <button type="button" tabIndex={-1} onClick={() => { setVariants(null); setPage('letters'); setLatin((v) => !v); }} aria-label="Changer d’alphabet" aria-pressed={latin} className={`${KEY_ACTION} ${COL}`}>🌐</button>
        )}
        {/* Android : la virgule à gauche de la barre d'espace. */}
        {skin.punctuation && <button type="button" tabIndex={-1} translate="no" onClick={() => type(',')} className={`${KEY_ACTION} ${COL}`}>,</button>}
        {/* Barre d'espace : prend la place restante ; porte le nom de la langue, dans cette langue. */}
        <button type="button" tabIndex={-1} translate="no" onClick={() => type(' ')} aria-label="Espace" className={`${KEY_LETTER} flex-1 text-[14px] text-soft truncate px-2`}>{latin ? 'ABC' : autonym(lang)}</button>
        {/* Android : le point à droite de la barre d'espace. */}
        {skin.punctuation && <button type="button" tabIndex={-1} translate="no" onClick={() => type('.')} className={`${KEY_ACTION} ${COL}`}>.</button>}
        <button type="button" tabIndex={-1} onClick={hide} aria-label="Fermer le clavier" className={`${KEY_ACTION} ${COL}`}>⌄</button>
        <button type="button" tabIndex={-1} onClick={enter} aria-label="Entrée" className={`${KEY_MAIN} text-[19px]`} style={{ flex: `0 0 calc(var(--kw) * ${skin.enter})` }}>⏎</button>
      </div>
    </div>
  );
// Fin de ClavierPanel.
}

/**
 * Le clavier intégré : rien sur ordinateur ni pour une langue sans disposition ; sur téléphone, il suit le curseur
 * (champs marqués `data-clavier`, voir useClavierProps) et s'affiche tant qu'un tel champ est en cours de saisie.
 */
export function Clavier() {
  const phone = useMediaQuery(CLAVIER_QUERY);
  const lang = useInterfaceLang();
  // Disposition de la langue de l'interface (null : langue non prise en charge).
  const main = useMemo(() => layoutFor(lang), [lang]);
  const { target } = useSyncExternalStore(subscribeClavier, getClavier, getClavier);

  // Suit le curseur : un champ marqué qui le reçoit ouvre le clavier ; quand il le perd, le clavier se ferme.
  useEffect(() => {
    if (!phone || !main) { closeClavier(); return undefined; }
    let timer = 0;
    const onIn = (e) => { if (e.target?.matches?.(CLAVIER_FIELDS)) { clearTimeout(timer); openClavier(e.target); } };
    const onOut = (e) => {
      if (e.target !== getClavier().target) return;
      // Fermeture différée : une touche du clavier rend aussitôt le curseur au champ.
      clearTimeout(timer);
      timer = setTimeout(() => { if (document.activeElement !== getClavier().target) closeClavier(); }, CLOSE_DELAY_MS);
    };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    // Champ déjà en cours de saisie au montage.
    if (document.activeElement?.matches?.(CLAVIER_FIELDS)) openClavier(document.activeElement);
    return () => { clearTimeout(timer); document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut); closeClavier(); };
  }, [phone, main]);

  // Rien à afficher : ordinateur, langue sans disposition, ou aucun champ en cours de saisie.
  if (!phone || !main || !target) return null;
  return createPortal(<ClavierPanel target={target} lang={lang} main={main} />, document.body);
// Fin de Clavier.
}
