import { ChevronsDown } from 'lucide-react';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { clamp, useScrollProgress, usePrefersReducedMotion } from '../lib/motion';
import { RecyclingScene, STAGES, stageIndex } from './RecyclingScene';

/** Fades and lifts its children in the first time they scroll into view. */
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal ${seen ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/** Thin bar at the top of the page that fills as you scroll. */
export function PageProgress() {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setV(max > 0 ? clamp(window.scrollY / max) : 0);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div className="fixed inset-x-0 top-0 z-50 h-[3px] bg-transparent pointer-events-none" aria-hidden>
      <div className="h-full bg-[#7fd1a3]" style={{ width: `${v * 100}%` }} />
    </div>
  );
}

/**
 * A tall section with a pinned stage. Scrolling moves one pile of plastic through the whole recycling
 * line; the result numbers appear once it is back in the loop.
 */
export function ScrollRecycle() {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  const scrolled = useScrollProgress(ref, !reduced);
  const p = reduced ? 1 : scrolled;
  const idx = stageIndex(p);
  const s = STAGES[idx];
  const done = p > 0.93;

  return (
    <section ref={ref} className="relative bg-rail text-rail-ink" style={reduced ? undefined : { height: '430vh' }} aria-label="Recycling, shown as you scroll">
      <div className={reduced ? 'py-16' : 'sticky top-0 h-screen overflow-hidden'}>
        <div className="max-w-6xl mx-auto px-5 h-full flex flex-col justify-center gap-4 md:gap-6">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="text-[11px] font-semibold tracking-wider uppercase text-[#9fd8b8]">Watch it happen</p>
              <h2 className="mt-1.5 text-[26px] md:text-[38px] leading-[1.08] font-semibold tracking-tight text-white">
                {reduced ? 'From bin to new material' : 'Keep scrolling. The pile recycles itself.'}
              </h2>
            </div>
            {!reduced && p < 0.04 && (
              <p className="hidden sm:flex items-center gap-1.5 text-[12px] text-rail-ink/70 animate-bounce">
                <ChevronsDown className="h-4 w-4" /> scroll
              </p>
            )}
          </div>

          <div className="rounded-lg border border-white/10 bg-[#0c1d16] shadow-lift overflow-hidden">
            <RecyclingScene progress={p} inKg={100} outKg={94.3} className="w-full h-auto block" label="One pile of plastic moving through collection, sorting, shredding, melting and pelletising" />
          </div>

          {reduced ? (
            <ol className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-2">
              {STAGES.map((st, i) => (
                <li key={st.key}>
                  <p className="num text-[11px] text-[#7fd1a3]">0{i + 1}</p>
                  <p className="mt-1 font-semibold text-white text-[15px]">{st.title}</p>
                  <p className="mt-1 text-[13px] text-rail-ink/80 leading-relaxed">{st.body}</p>
                </li>
              ))}
            </ol>
          ) : (
            <div className="grid md:grid-cols-[1.4fr_1fr] gap-4 md:gap-8 items-end min-h-[118px]">
              <div key={s.key} className="stage-swap">
                <p className="num text-[12px] text-[#7fd1a3]">
                  0{idx + 1} / 0{STAGES.length}
                </p>
                <p className="mt-1 text-[20px] md:text-[26px] font-semibold text-white leading-tight">{s.title}</p>
                <p className="mt-1.5 text-[14px] md:text-[15px] text-rail-ink/85 leading-relaxed max-w-xl">{s.body}</p>
              </div>
              <div>
                {done ? (
                  <div className="grid grid-cols-3 gap-2">
                    {[['94.3 kg', 'verified recycled'], ['121.6 kg', 'CO₂e avoided'], ['943', 'points earned']].map(([v, l], i) => (
                      <div key={l} className="pop-in rounded-lg border border-[#7fd1a3]/40 bg-[#7fd1a3]/10 px-3 py-2.5" style={{ animationDelay: `${i * 110}ms` }}>
                        <p className="num text-[18px] md:text-[20px] font-semibold text-[#9ee6bd]">{v}</p>
                        <p className="text-[11px] text-rail-ink/80 leading-tight">{l}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] text-rail-ink/60 leading-relaxed">Example from our demo: 100 kg listed, 94.3 kg verified by the recycler. The totals only move at the end.</p>
                )}
                <div className="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden" aria-hidden>
                  <div className="h-full bg-[#7fd1a3]" style={{ width: `${p * 100}%` }} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
