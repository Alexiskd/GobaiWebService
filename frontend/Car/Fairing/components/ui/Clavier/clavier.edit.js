// Édition de texte du clavier intégré : insertion, effacement, majuscule automatique, puis écriture dans le champ.
// Les trois premières fonctions sont pures (testées dans clavier.edit.test.js) ; les suivantes touchent la page.

/** Découpe un texte en caractères visibles (lettre et ses signes combinants, émoji composé) quand c'est possible. */
function graphemes(text) {
  // Intl.Segmenter garde ensemble « é » décomposé, une syllabe devanagari, un émoji à plusieurs codes.
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment);
  }
  // Sans lui : un élément par point de code.
  return Array.from(text);
// Fin de graphemes.
}

/**
 * Insère `text` à la place de la sélection [start, end] de `value`. `max` : longueur maximale du champ (-1 : aucune).
 * Renvoie { value, caret } : le nouveau texte et la position du curseur, juste après l'insertion.
 */
export function insertText(value, start, end, text, max = -1) {
  // Bornes de la sélection, ramenées dans le texte et remises dans l'ordre.
  const a = Math.max(0, Math.min(value.length, Math.min(start, end)));
  const b = Math.max(0, Math.min(value.length, Math.max(start, end)));
  // Place restante : le texte inséré est coupé pour ne pas dépasser la longueur maximale.
  const room = max >= 0 ? Math.max(0, max - (value.length - (b - a))) : Infinity;
  const added = room === Infinity ? text : graphemes(text).reduce((out, g) => (out.length + g.length <= room ? out + g : out), '');
  return { value: value.slice(0, a) + added + value.slice(b), caret: a + added.length };
// Fin de insertText.
}

/** Efface la sélection, ou le caractère visible avant le curseur. Renvoie { value, caret }. */
export function deleteBack(value, start, end) {
  const a = Math.max(0, Math.min(value.length, Math.min(start, end)));
  const b = Math.max(0, Math.min(value.length, Math.max(start, end)));
  // Une sélection : elle est effacée.
  if (a !== b) return { value: value.slice(0, a) + value.slice(b), caret: a };
  // Début du texte : rien à effacer.
  if (a === 0) return { value, caret: 0 };
  // Dernier caractère visible avant le curseur.
  const before = graphemes(value.slice(0, a));
  const last = before[before.length - 1] ?? '';
  return { value: value.slice(0, a - last.length) + value.slice(a), caret: a - last.length };
// Fin de deleteBack.
}

/** Majuscule automatique : au début du champ, et après un point, un point d'exclamation ou d'interrogation. */
export function wantsCapital(value, caret) {
  // Texte avant le curseur.
  const before = value.slice(0, Math.max(0, caret));
  return before.trim() === '' || /[.!?…]\s+$/.test(before) || /\n$/.test(before);
// Fin de wantsCapital.
}

/** Sélection d'un champ : { start, end } ; à la fin du texte quand le champ ne la donne pas. */
function selectionOf(el) {
  const n = el.value.length;
  // Certains types de champ refusent la lecture de la sélection.
  try { return { start: el.selectionStart ?? n, end: el.selectionEnd ?? n }; } catch { return { start: n, end: n }; }
// Fin de selectionOf.
}

/**
 * Écrit dans un champ <input> ou <textarea> comme le ferait le clavier du téléphone : la valeur est posée par le
 * mécanisme du navigateur puis un événement « input » est émis, pour que React (onChange) suive le changement.
 * `change(value, start, end)` renvoie { value, caret }.
 */
function applyTo(el, change) {
  const { start, end } = selectionOf(el);
  const next = change(el.value, start, end);
  // Rien n'a changé : pas d'événement.
  if (next.value === el.value) return;
  // Pose native de la valeur (React remplace celle de l'élément : il faut celle du prototype).
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, next.value);
  // Curseur après le changement, puis annonce du changement.
  try { el.setSelectionRange(next.caret, next.caret); } catch { /* type de champ sans sélection */ }
  el.dispatchEvent(new Event('input', { bubbles: true }));
// Fin de applyTo.
}

/** Tape `text` dans le champ, à la place de la sélection. */
export const typeInto = (el, text) => applyTo(el, (value, start, end) => insertText(value, start, end, text, el.maxLength ?? -1));

/** Efface en arrière dans le champ. */
export const eraseIn = (el) => applyTo(el, deleteBack);

/**
 * Touche Entrée : le champ reçoit l'événement clavier (les composants y réagissent : envoyer, choisir une suggestion).
 * Si personne ne l'a traité : retour à la ligne dans une zone de texte, sinon envoi du formulaire du champ.
 */
export function pressEnter(el) {
  const handled = !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
  if (handled) return;
  if (el instanceof HTMLTextAreaElement) typeInto(el, '\n');
  else el.form?.requestSubmit?.();
// Fin de pressEnter.
}

/** Le curseur du champ demande-t-il une majuscule ? */
export function capitalAt(el) {
  const { start } = selectionOf(el);
  return wantsCapital(el.value, start);
// Fin de capitalAt.
}
