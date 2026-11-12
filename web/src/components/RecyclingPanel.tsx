import { Check, RotateCcw } from 'lucide-react';
import { useTween } from '../lib/motion';
import { kg } from '../lib/format';
import type { BatchDetail, BatchStatus } from '../lib/types';
import { RecyclingScene } from './RecyclingScene';
import { Button, Card, CardHeader, cx } from './ui';

/** Where the animated line should stand for each real batch status. */
const TARGET: Record<BatchStatus, number> = { OPEN: 0, DISPATCHED: 0.1, RECEIVED: 0.52, RECYCLED: 1, REJECTED: 0.22 };

const STEPS: { label: string; at: number }[] = [
  { label: 'Dispatched', at: 0.08 },
  { label: 'Intake verified', at: 0.3 },
  { label: 'Shredded', at: 0.5 },
  { label: 'Pelletised', at: 0.78 },
  { label: 'Recycled', at: 0.98 },
];

const SUBTITLE: Record<BatchStatus, string> = {
  OPEN: '',
  DISPATCHED: 'On its way to the recycler. The line starts once intake is verified.',
  RECEIVED: 'Intake verified. The material is being processed. Confirm the output when it is done.',
  RECYCLED: 'Recycled. These are the weights that now count in impact and rewards.',
  REJECTED: 'The recycler rejected this batch at intake, so none of it counts.',
};

/** Animated progress of a batch through the recycling line. It reacts when the recycler records intake or confirms output. */
export function RecyclingPanel({ b }: { b: BatchDetail }) {
  const { value, replay } = useTween(TARGET[b.status], { from: 0, duration: 3400 });
  const inKg = b.acceptedKg ?? b.receivedKg ?? b.totalKg;
  const rejected = b.status === 'REJECTED';
  const yieldPct = b.outputKg && b.acceptedKg ? Math.round((b.outputKg / b.acceptedKg) * 1000) / 10 : null;
  const finished = b.status === 'RECYCLED' && value > 0.985;

  return (
    <Card>
      <CardHeader
        title="Recycling progress"
        subtitle={SUBTITLE[b.status]}
        action={
          <Button variant="secondary" size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={replay}>
            Replay
          </Button>
        }
      />
      <div className="p-4 space-y-4">
        <div className="rounded-lg border border-line bg-[#0c1d16] overflow-hidden">
          <RecyclingScene progress={value} inKg={rejected ? undefined : inKg} outKg={b.status === 'RECYCLED' ? b.outputKg ?? undefined : undefined} rejected={rejected} className="w-full h-auto block" label={`Recycling progress for batch ${b.code}`} />
        </div>
        <ol className="grid grid-cols-5 gap-2" aria-label="Recycling steps">
          {STEPS.map((s, i) => {
            const on = !rejected && value >= s.at;
            return (
              <li key={s.label} className="min-w-0">
                <div className="h-1.5 rounded-full bg-sunken overflow-hidden">
                  <div className={cx('h-full rounded-full transition-[width] duration-300', on ? 'bg-accent' : 'bg-transparent')} style={{ width: on ? '100%' : '0%' }} />
                </div>
                <p className={cx('mt-1.5 text-[12px] leading-tight flex items-center gap-1', on ? 'text-ink font-medium' : 'text-muted')}>
                  {on && <Check className="h-3 w-3 text-accent shrink-0" />}
                  <span className="truncate">{s.label}</span>
                </p>
                <span className="sr-only">Step {i + 1}</span>
              </li>
            );
          })}
        </ol>
        {finished && (
          <dl className="grid grid-cols-3 gap-3">
            {[['Accepted at intake', kg(b.acceptedKg)], ['Recycled output', kg(b.outputKg)], ['Yield', yieldPct === null ? '—' : `${yieldPct}%`]].map(([k, v], i) => (
              <div key={k} className="pop-in rounded-lg border border-accent/40 bg-accent-soft px-3 py-2.5" style={{ animationDelay: `${i * 100}ms` }}>
                <dt className="text-[11px] text-accent-strong">{k}</dt>
                <dd className="num text-[18px] font-semibold text-accent-strong">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Card>
  );
}

/** Tiny five-segment bar for lists. */
export function StageBar({ status }: { status: BatchStatus }) {
  const n = status === 'RECYCLED' ? 5 : status === 'RECEIVED' ? 3 : status === 'DISPATCHED' ? 1 : 0;
  return (
    <span className="inline-flex gap-0.5 align-middle" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className={cx('h-1 w-4 rounded-full', status === 'REJECTED' ? 'bg-danger/40' : i < n ? 'bg-accent' : 'bg-line')} />
      ))}
    </span>
  );
}
