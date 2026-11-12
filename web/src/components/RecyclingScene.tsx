import { useId } from 'react';
import { clamp, lerp, smooth } from '../lib/motion';

/**
 * One SVG scene that shows plastic going from a collection bin, through sorting, shredding, melting
 * and pelletising, into new material. Everything is a pure function of `progress` (0 to 1), so the same
 * scene can be driven by the scroll position (landing page) or by a timed tween (recycler results).
 */
export const STAGES = [
  { key: 'collect', short: 'Collect', title: 'Collected and weighed', body: 'Bottles leave the bin on the collector’s scale. The weight is the first thing someone other than the generator checks.' },
  { key: 'sort', short: 'Sort', title: 'Sorted by plastic type', body: 'The recycler scans each lot and confirms the type. Gemini only suggested it; a person decides.' },
  { key: 'shred', short: 'Shred', title: 'Shredded into flakes', body: 'Clean, single-type plastic is cut into small flakes. Mixed or dirty plastic is what makes bales get rejected.' },
  { key: 'melt', short: 'Melt', title: 'Melted and pelletised', body: 'Flakes are melted, filtered and cut into pellets, the form manufacturers buy.' },
  { key: 'reborn', short: 'Reborn', title: 'Back in the loop as new material', body: 'The output weight is recorded. Only now do recycled kilograms, CO₂ avoided and points count.' },
] as const;

export const stageIndex = (p: number) => Math.min(STAGES.length - 1, Math.floor(clamp(p, 0, 0.9999) * STAGES.length));

const PALETTE = ['#6fb3d9', '#e0a43b', '#7fd1a3', '#cfd8d3', '#d96c5b', '#9a8be0', '#5fb7b0', '#e3c86a', '#8fc6ef'];
const N = PALETTE.length;
const DELAY = 0.03;
const BELT_Y = 262;
const X0 = 40;
const X1 = 880;
const ST = { bin: 70, sort: 250, shred: 450, melt: 640, product: 855 };

const INK = '#d6e4db';
const LINE = '#3f7a5f';
const PANEL = '#17372b';
const GREEN = '#7fd1a3';

type Props = {
  progress: number;
  /** Weight going in (kg). Shown as "processed" while the scene runs. */
  inKg?: number;
  /** Weight coming out (kg). Counts up while the product fills. */
  outKg?: number;
  rejected?: boolean;
  className?: string;
  label?: string;
};

export function RecyclingScene({ progress, inKg, outKg, rejected = false, className, label = 'Recycling animation' }: Props) {
  const uid = useId().replace(/:/g, '');
  const p = clamp(progress);
  const idx = stageIndex(p);
  const fill = smooth(0.78, 1, p);
  const processed = inKg !== undefined ? inKg * smooth(0, 0.9, p) : undefined;
  const produced = outKg !== undefined ? outKg * fill : undefined;
  const heat = smooth(0.52, 0.66, p) * (1 - smooth(0.9, 1, p) * 0.7);
  const spin = p * 1800;

  const items = Array.from({ length: N }, (_, i) => {
    const t = clamp((p - i * DELAY) / (1 - (N - 1) * DELAY));
    const x = lerp(X0, X1, t);
    const wob = Math.sin(p * 34 + i * 1.7) * (rejected ? 7 : 2.5);
    const bottle = smooth(0, 0.02, t) * (1 - smooth(0.4, 0.48, t));
    const flakes = smooth(0.5, 0.56, t) * (1 - smooth(0.62, 0.68, t));
    const pellets = smooth(0.7, 0.76, t) * (1 - smooth(0.93, 0.99, t));
    const drop = smooth(0.89, 0.97, t) * 36;
    return { i, t, x, wob, bottle, flakes, pellets, drop };
  });

  return (
    <svg viewBox="0 0 960 380" role="img" aria-label={label} className={className} preserveAspectRatio="xMidYMid meet">
      <defs>
        <clipPath id={`crate-${uid}`}>
          <rect x={ST.product - 46} y={BELT_Y - 92 * fill} width="92" height={92 * fill + 1} />
        </clipPath>
        <radialGradient id={`glow-${uid}`}>
          <stop offset="0" stopColor="#ffb25b" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffb25b" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* slowly turning recycle ring, driven by the same progress */}
      <g transform={`translate(480 175) rotate(${p * 360})`} opacity="0.09" fill="none" stroke={GREEN}>
        <circle r="150" strokeWidth="14" strokeDasharray="286 28.5" />
        {[0, 120, 240].map((a) => {
          const end = ((286 / 150) * 180) / Math.PI + a;
          return <polygon key={a} points="-16,-8 16,-8 0,22" fill={GREEN} stroke="none" transform={`rotate(${end}) translate(150 0) rotate(90)`} />;
        })}
      </g>

      {/* belt */}
      <line x1="0" y1={BELT_Y + 4} x2="960" y2={BELT_Y + 4} stroke="#264a3b" strokeWidth="8" />
      <line x1="0" y1={BELT_Y + 4} x2="960" y2={BELT_Y + 4} stroke="#4b8a6d" strokeWidth="2" strokeDasharray="10 16" className="belt-run" />

      {/* items travel behind the machines so they look like they pass through them */}
      {items.map((it) => (
        <g key={it.i} transform={`translate(${it.x} ${BELT_Y + it.drop})`}>
          <g opacity={it.bottle} transform={`rotate(${it.wob} 0 -10)`}>
            <rect x="-11" y="-46" width="22" height="38" rx="6" fill={PALETTE[it.i]} fillOpacity="0.92" />
            <rect x="-5" y="-57" width="10" height="13" rx="2" fill={PALETTE[it.i]} fillOpacity="0.92" />
            <rect x="-6.5" y="-61" width="13" height="5" rx="1.5" fill="#0f2a20" />
            <rect x="-7" y="-38" width="3" height="22" rx="1.5" fill="#fff" fillOpacity="0.35" />
          </g>
          <g opacity={it.flakes}>
            {[[-9, -9, 8], [5, -6, 6], [-3, -19, 7], [10, -17, 5]].map(([dx, dy, s], k) => (
              <polygon key={k} points={`0,${-s} ${s},${s * 0.6} ${-s * 0.8},${s * 0.8}`} transform={`translate(${dx} ${dy}) rotate(${p * 240 + it.i * 40 + k * 70})`} fill={PALETTE[it.i]} />
            ))}
          </g>
          <g opacity={it.pellets}>
            {[[-7, -4], [0, -5], [7, -4], [-3, -10], [4, -10]].map(([dx, dy], k) => (
              <circle key={k} cx={dx} cy={dy} r="3.4" fill="#e8f2ec" />
            ))}
          </g>
        </g>
      ))}

      {/* 1 bin */}
      <g>
        <path d={`M${ST.bin - 44} 188 L${ST.bin + 42} 188 L${ST.bin + 34} ${BELT_Y} L${ST.bin - 36} ${BELT_Y} Z`} fill={PANEL} stroke={LINE} strokeWidth="2" />
        <rect x={ST.bin - 50} y="178" width="98" height="12" rx="3" fill="#1f4a39" stroke={LINE} strokeWidth="2" />
        {[0, 1, 2, 3].map((k) => (
          <circle key={k} cx={ST.bin - 24 + k * 16} cy={200 + ((k * 7) % 3) * 6} r="5" fill={PALETTE[k]} opacity={0.9 * (1 - smooth(0.05, 0.3, p) * 0.7)} />
        ))}
      </g>

      {/* 2 sorter: gantry with a scanning beam */}
      <g>
        <rect x={ST.sort - 38} y="150" width="76" height="12" rx="3" fill={PANEL} stroke={LINE} strokeWidth="2" />
        <rect x={ST.sort - 38} y="150" width="8" height={BELT_Y - 150} fill={PANEL} stroke={LINE} strokeWidth="2" />
        <rect x={ST.sort + 30} y="150" width="8" height={BELT_Y - 150} fill={PANEL} stroke={LINE} strokeWidth="2" />
        <rect x={ST.sort - 28} y={166 + 78 * (0.5 + 0.5 * Math.sin(p * 46))} width="56" height="2.5" rx="1" fill={GREEN} opacity={0.35 + 0.65 * smooth(0.12, 0.3, p) * (1 - smooth(0.4, 0.5, p))} />
        <circle cx={ST.sort} cy="140" r="6" fill={GREEN} opacity={0.4 + 0.6 * Math.abs(Math.sin(p * 30))} />
      </g>

      {/* 3 shredder: two counter-rotating rollers */}
      <g>
        <rect x={ST.shred - 44} y="168" width="88" height={BELT_Y - 168} rx="8" fill={PANEL} stroke={LINE} strokeWidth="2" />
        <path d={`M${ST.shred - 40} 150 L${ST.shred + 40} 150 L${ST.shred + 26} 168 L${ST.shred - 26} 168 Z`} fill="#1f4a39" stroke={LINE} strokeWidth="2" />
        {[-1, 1].map((d) => (
          <g key={d} transform={`translate(${ST.shred + d * 19} 222) rotate(${spin * -d})`}>
            <circle r="18" fill="#0f2a20" stroke={GREEN} strokeWidth="1.5" />
            {[0, 60, 120, 180, 240, 300].map((a) => (
              <rect key={a} x="-2" y="-22" width="4" height="12" rx="1" fill={GREEN} transform={`rotate(${a})`} />
            ))}
          </g>
        ))}
      </g>

      {/* 4 melter and pelletiser */}
      <g>
        <circle cx={ST.melt} cy="218" r={70 + 10 * heat} fill={`url(#glow-${uid})`} opacity={heat * 0.55} />
        <rect x={ST.melt - 40} y="172" width="80" height={BELT_Y - 172} rx="8" fill={PANEL} stroke={heat > 0.2 ? '#ffb25b' : LINE} strokeWidth="2" />
        {[-18, 0, 18].map((dx, k) => (
          <path key={dx} d={`M${ST.melt + dx} 232 q 5 -8 0 -16 q -5 -8 0 -16`} fill="none" stroke="#ffb25b" strokeWidth="2.5" strokeLinecap="round" opacity={heat} className="heat-wave" style={{ animationDelay: `${k * 0.25}s` }} />
        ))}
        <rect x={ST.melt + 40} y="228" width="26" height="30" rx="3" fill="#1f4a39" stroke={LINE} strokeWidth="2" />
        <rect x={ST.melt - 14} y="160" width="28" height="14" rx="2" fill="#1f4a39" stroke={LINE} strokeWidth="2" />
      </g>

      {/* 5 product crate */}
      <g>
        <g clipPath={`url(#crate-${uid})`}>
          <rect x={ST.product - 46} y={BELT_Y - 92} width="92" height="92" rx="6" fill={GREEN} opacity="0.88" />
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <circle key={k} cx={ST.product - 34 + k * 14} cy={BELT_Y - 10 - (k % 3) * 9} r="3.4" fill="#e8f2ec" opacity="0.55" />
          ))}
        </g>
        <rect x={ST.product - 46} y={BELT_Y - 92} width="92" height="92" rx="6" fill="none" stroke={fill > 0.98 ? GREEN : LINE} strokeWidth="2.5" strokeDasharray={fill > 0.98 ? undefined : '6 5'} />
        {produced !== undefined && (
          <text x={ST.product} y={BELT_Y - 102} textAnchor="middle" fontSize="15" fontFamily="IBM Plex Mono, monospace" fontWeight="600" fill={GREEN}>
            {produced.toFixed(1)} kg
          </text>
        )}
      </g>

      {/* station names */}
      {([['bin', 'Collect'], ['sort', 'Sort'], ['shred', 'Shred'], ['melt', 'Melt'], ['product', 'Reborn']] as const).map(([k, name], n) => (
        <g key={k}>
          <circle cx={ST[k]} cy="310" r={n === idx ? 5 : 3.5} fill={n <= idx ? GREEN : '#2c5645'} />
          <text x={ST[k]} y="334" textAnchor="middle" fontSize="13" fontWeight={n === idx ? 700 : 500} fill={n === idx ? '#fff' : INK} opacity={n === idx ? 1 : 0.6} fontFamily="IBM Plex Sans, system-ui, sans-serif">
            {name}
          </text>
        </g>
      ))}

      {/* readout */}
      <text x="24" y="34" fontSize="13" fontFamily="IBM Plex Mono, monospace" fill={INK} opacity="0.75">
        {`STAGE ${idx + 1} / ${STAGES.length}  ·  ${STAGES[idx].short.toUpperCase()}`}
      </text>
      {processed !== undefined && (
        <text x="936" y="34" textAnchor="end" fontSize="13" fontFamily="IBM Plex Mono, monospace" fill={INK} opacity="0.75">
          {`${processed.toFixed(1)} kg processed`}
        </text>
      )}

      {rejected && (
        <g>
          <rect x="0" y="0" width="960" height="380" fill="#3a1410" opacity="0.55" />
          <text x="480" y="190" textAnchor="middle" fontSize="26" fontWeight="700" fill="#ffb4a8" fontFamily="IBM Plex Sans, system-ui, sans-serif">
            Rejected at intake. Not counted.
          </text>
        </g>
      )}
    </svg>
  );
}
