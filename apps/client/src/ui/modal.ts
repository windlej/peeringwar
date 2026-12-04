/**
 * One modal manager for every dialog layer.
 *
 * Usage (inside a dialog component):
 *
 *   const box = useRef<HTMLDivElement>(null);
 *   const first = useRef<HTMLButtonElement>(null);
 *   useModal(box, onClose, { initialFocus: first });
 *   return <div className="modal-bg" onClick={onClose}>
 *     <div ref={box} role="dialog" aria-modal="true" ...>...</div></div>;
 *
 * - Layers form a stack. Escape closes the TOP layer only (calls its latest
 *   `onClose`). Pass `{ dismissible: false }` for a layer Escape must not close;
 *   Escape is then swallowed so nothing behind it reacts.
 * - Focus moves into the dialog on open (`initialFocus`, else the first
 *   focusable element, else the dialog itself), Tab/Shift+Tab cycle inside the
 *   top layer, and focus returns to the trigger element on close.
 * - While any layer is open, `isModalOpen()` is true; App.tsx suspends all
 *   screen shortcuts (raid keys, editor keys, map/log Escape) on it.
 * - `onClose` may be an inline function: it is read through a ref, so the
 *   listener is never re-bound.
 */
import { useEffect, useRef, type RefObject } from 'react';

export interface ModalLayer {
  /** Called on Escape when this layer is on top and dismissible. */
  close: () => void;
  dismissible: boolean;
  /** The dialog element, for focus trapping. */
  el: () => HTMLElement | null;
}

export type KeyAction =
  | { type: 'close'; layer: ModalLayer }
  | { type: 'swallow' }
  | { type: 'trap' }
  | null;

/** Pure stack of open layers. Exported for tests. */
export class ModalStack {
  private layers: ModalLayer[] = [];
  push(l: ModalLayer) { this.layers.push(l); }
  remove(l: ModalLayer) {
    const i = this.layers.lastIndexOf(l);
    if (i >= 0) this.layers.splice(i, 1);
  }
  top(): ModalLayer | null { return this.layers[this.layers.length - 1] ?? null; }
  get size() { return this.layers.length; }
  /** What a key press means while layers are open. `null`: not ours. */
  keyAction(key: string): KeyAction {
    const top = this.top();
    if (!top) return null;
    if (key === 'Escape') return top.dismissible ? { type: 'close', layer: top } : { type: 'swallow' };
    if (key === 'Tab') return { type: 'trap' };
    return null;
  }
}

/**
 * Where Tab should go inside a trap of `count` focusables, given the index of
 * the focused one (-1 when focus is outside or on the container).
 * Returns the index to focus, or null to let the browser move normally.
 */
export function trapTarget(count: number, current: number, shift: boolean): number | null {
  if (count === 0) return null;
  if (current < 0) return shift ? count - 1 : 0;
  if (shift && current === 0) return count - 1;
  if (!shift && current === count - 1) return 0;
  return null;
}

const stack = new ModalStack();

/** True while any modal layer is open. */
export function isModalOpen(): boolean {
  return stack.size > 0;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((e) => e.getClientRects().length > 0);
}

function focusEl(el: HTMLElement | null | undefined) {
  el?.focus({ preventScroll: true });
}

let bound = false;
function bind() {
  if (bound || typeof window === 'undefined') return;
  bound = true;
  // Capture phase on window: runs before App's screen shortcuts and stops them.
  window.addEventListener('keydown', (e) => {
    const act = stack.keyAction(e.key);
    if (!act) return;
    if (act.type === 'trap') {
      const root = stack.top()!.el();
      if (!root) return;
      const items = focusables(root);
      const idx = items.indexOf(document.activeElement as HTMLElement);
      const inside = root.contains(document.activeElement);
      const to = trapTarget(items.length, inside ? idx : -1, e.shiftKey);
      if (items.length === 0) {
        e.preventDefault();
        focusEl(root);
      } else if (to !== null) {
        e.preventDefault();
        focusEl(items[to]);
      }
      e.stopImmediatePropagation();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (act.type === 'close') act.layer.close();
  }, true);
}

/** Focus the current screen's heading (or main) when no modal is open. */
export function focusScreen() {
  if (isModalOpen()) return;
  const el = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('.landing h1') ?? document.querySelector<HTMLElement>('main');
  if (!el) return;
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  focusEl(el);
}

export interface ModalOptions {
  /** Element to focus on open. Default: first focusable in the dialog. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** false: Escape does not close this layer (it is still swallowed). Default true. */
  dismissible?: boolean;
}

export function useModal(ref: RefObject<HTMLElement | null>, onClose: () => void, opts: ModalOptions = {}) {
  const close = useRef(onClose);
  close.current = onClose;
  const o = useRef(opts);
  o.current = opts;
  useEffect(() => {
    bind();
    const trigger = document.activeElement as HTMLElement | null;
    const layer: ModalLayer = {
      close: () => close.current(),
      get dismissible() { return o.current.dismissible ?? true; },
      el: () => ref.current,
    };
    stack.push(layer);
    const root = ref.current;
    if (root) {
      const first = o.current.initialFocus?.current ?? focusables(root)[0];
      if (first) focusEl(first);
      else {
        if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
        focusEl(root);
      }
    }
    return () => {
      stack.remove(layer);
      // Back to the trigger if it still exists; otherwise to the next layer or the screen.
      if (trigger && trigger !== document.body && trigger.isConnected) return focusEl(trigger);
      const next = stack.top()?.el();
      if (next) {
        focusEl(focusables(next)[0] ?? next);
      } else {
        // Let React finish committing any screen change first.
        setTimeout(focusScreen, 0);
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
