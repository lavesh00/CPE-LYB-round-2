import { RefObject, useCallback, useEffect, useRef, useState } from 'react';

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 below `a`, 1 above `b`, smooth in between. */
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false));
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/**
 * Progress (0 to 1) of a tall "pinned" section: 0 when its top reaches the top of the viewport,
 * 1 when its bottom reaches the bottom of the viewport.
 */
export function useScrollProgress(ref: RefObject<HTMLElement>, enabled = true): number {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      const v = span > 0 ? clamp(-r.top / span) : 0;
      setP((old) => (Math.abs(old - v) < 0.0015 ? old : v));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref, enabled]);
  return p;
}

/**
 * Animates a number toward `target`. Starts from `from` on first mount (so a page can "play" its
 * result), then eases from wherever it is whenever `target` changes. `replay()` runs it again from `from`.
 */
export function useTween(target: number, opts: { from?: number; duration?: number; instant?: boolean } = {}) {
  const { from = 0, duration = 2600, instant = false } = opts;
  const [value, setValue] = useState(instant ? target : from);
  const valueRef = useRef(value);
  const raf = useRef(0);
  const [nonce, setNonce] = useState(0);

  const run = useCallback(
    (start: number, end: number) => {
      cancelAnimationFrame(raf.current);
      if (instant || start === end) {
        valueRef.current = end;
        setValue(end);
        return;
      }
      const t0 = performance.now();
      const d = Math.max(400, duration * Math.min(1, Math.abs(end - start) / 0.6 + 0.25));
      const step = (now: number) => {
        const k = clamp((now - t0) / d);
        const v = lerp(start, end, easeInOut(k));
        valueRef.current = v;
        setValue(v);
        if (k < 1) raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    },
    [duration, instant],
  );

  useEffect(() => {
    run(nonce > 0 ? from : valueRef.current, target);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, nonce, run]);

  return { value, replay: () => setNonce((n) => n + 1) };
}
