import { useEffect, useRef, useState } from 'react';
import { fxBus, prefersReducedMotion, view } from '../fx';
import { outagePops } from '../armyBar';

interface Pop {
  id: number;
  pct: number;
  from: { x: number; y: number } | null;
}

/** Where pops land: the HUD's outage counter (client px), or null before it is laid out. */
function counterPoint(): { x: number; y: number } | null {
  const el = document.querySelector('.hud .outage b');
  if (!el) return null;
  const b = el.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
}

/**
 * "+N%" pops: the moment a weighted building goes dark or is destroyed, its share of the outage
 * flies from the building to the outage counter, which then bumps. Reduced motion: no flight; the
 * pop shows still beside the counter and fades. Decorative (aria-hidden): the counter and the
 * toasts already say it in words.
 */
export function OutagePops() {
  const [pops, setPops] = useState<Pop[]>([]);
  const popped = useRef(new Set<number>());
  const nextId = useRef(1);
  useEffect(() => {
    const off = fxBus.on((events, sim) => {
      const fresh = outagePops(events, sim, popped.current);
      if (fresh.length === 0) return;
      setPops((list) => [...list, ...fresh.map((p) => ({ id: nextId.current++, pct: p.pct, from: view.nodeScreen(p.node) }))].slice(-8));
    });
    const offReset = fxBus.onReset(() => {
      popped.current = new Set();
      setPops([]);
    });
    return () => {
      off();
      offReset();
    };
  }, []);
  const done = (id: number) => setPops((list) => list.filter((p) => p.id !== id));
  return (
    <div className="outage-pops" aria-hidden="true">
      {pops.map((p) => <PopEl key={p.id} pop={p} onDone={() => done(p.id)} />)}
    </div>
  );
}

function PopEl({ pop, onDone }: { pop: Pop; onDone: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const el = ref.current;
    const to = counterPoint();
    if (!el || !to) {
      doneRef.current();
      return;
    }
    const counter = document.querySelector('.hud .outage');
    const bump = () => {
      counter?.classList.remove('bump');
      // Restart the bump animation on repeated pops.
      void (counter as HTMLElement | null)?.offsetWidth;
      counter?.classList.add('bump');
      setTimeout(() => counter?.classList.remove('bump'), 700);
    };
    const still = prefersReducedMotion() || !pop.from || typeof el.animate !== 'function';
    if (still) {
      // Static: beside the counter, then fade.
      el.style.left = `${to.x + 26}px`;
      el.style.top = `${to.y}px`;
      bump();
      const a = typeof el.animate === 'function'
        ? el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1400, easing: 'linear' })
        : null;
      if (a) a.onfinish = () => doneRef.current();
      else setTimeout(() => doneRef.current(), 1400);
      return () => a?.cancel();
    }
    const from = pop.from!;
    el.style.left = `${from.x}px`;
    el.style.top = `${from.y}px`;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const a = el.animate([
      { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 },
      { transform: 'translate(-50%, calc(-50% - 18px)) scale(1.15)', opacity: 1, offset: 0.22 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.8)`, opacity: 0.9 },
    ], { duration: 900, easing: 'cubic-bezier(.5, 0, .3, 1)' });
    a.onfinish = () => {
      bump();
      doneRef.current();
    };
    return () => a.cancel();
  }, []);
  return <span ref={ref} className="outage-pop">+{pop.pct}%</span>;
}

/**
 * The outage counter's number, counting up to the sim's value instead of jumping (about half a
 * second). Reduced motion: shows the value at once.
 */
export function useTicking(target: number): number {
  const [shown, setShown] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    if (prefersReducedMotion() || target < cur.current || typeof requestAnimationFrame !== 'function') {
      cur.current = target;
      setShown(target);
      return;
    }
    const start = cur.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / 550);
      const v = start + (target - start) * (1 - (1 - k) * (1 - k));
      cur.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}
