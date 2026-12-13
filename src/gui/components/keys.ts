import { onCleanup } from 'solid-js';
import { DOUBLE_TAP_MS } from '../../shared/rows.ts';

export interface KeyActions {
  /** Whether a sub-dialog (prompt, confirm) is open on top: keys are ignored then. */
  subOpen: () => boolean;
  move: (delta: number) => void;
  remove: () => Promise<void>;
  edit: () => Promise<void>;
  add: () => Promise<void>;
  addNewEntity: () => Promise<void>;
}

/** Vim-like keys for the dialog, on the document so they keep working after a click moved focus away. */
export function installKeys(a: KeyActions) {
  let pendingD = 0;
  let pendingG = 0;

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.altKey) return;
    const k = e.key;
    if (e.ctrlKey) {
      if (k === 'd') a.move(10);
      else if (k === 'u') a.move(-10);
      else return;
      return e.preventDefault();
    }
    if (k === 'j' || k === 'ArrowDown') a.move(1);
    else if (k === 'k' || k === 'ArrowUp') a.move(-1);
    else if (k === 'PageDown') a.move(10);
    else if (k === 'PageUp') a.move(-10);
    else if (k === 'g') {
      const now = Date.now();
      if (now - pendingG < DOUBLE_TAP_MS) {
        pendingG = 0;
        a.move(-100000);
      } else pendingG = now;
    } else if (k === 'G' || k === 'End') a.move(100000);
    else if (k === 'Home') a.move(-100000);
    else if (k === 'd') {
      const now = Date.now();
      if (now - pendingD < DOUBLE_TAP_MS) {
        pendingD = 0;
        void a.remove();
      } else pendingD = now;
    } else if (k === 'e') void a.edit();
    else if (k === 'a') void a.add();
    else if (k === 'A') void a.addNewEntity();
    else return;
    e.preventDefault();
  };
  const onDocKey = (e: KeyboardEvent) => {
    if (a.subOpen()) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('input, textarea, select, [role="menu"], [role="listbox"], [contenteditable="true"]')) return;
    if ((e.key === 'Enter' || e.key === ' ') && target?.closest('button')) return;
    onKey(e);
  };
  document.addEventListener('keydown', onDocKey);
  onCleanup(() => document.removeEventListener('keydown', onDocKey));
}
