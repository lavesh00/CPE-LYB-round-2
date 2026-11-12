import { Check, CircleDot, X } from 'lucide-react';
import { ACTION_LABEL, CUSTODY, dateTime, RESIN, STATUS_LABEL } from '../lib/format';
import type { AuditEvent, ListingStatus, MatchCandidate, MatchResult, PlasticType } from '../lib/types';
import { Badge, Button, cx } from './ui';

/** Resin identification mark: triangle with code number, plus the type name. */
export function ResinMark({ type, size = 20 }: { type: PlasticType | 'UNKNOWN'; size?: number }) {
  const r = RESIN[type] ?? RESIN.UNKNOWN;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      <path d="M12 2.5 22 20.5H2Z" fill="none" stroke={r.color} strokeWidth="2.2" strokeLinejoin="round" />
      <text x="12" y="17.6" textAnchor="middle" fontSize="9.5" fontWeight="700" fontFamily="IBM Plex Mono, monospace" fill={r.color}>
        {r.code}
      </text>
    </svg>
  );
}
export function ResinChip({ type, size = 'md', title }: { type: PlasticType | 'UNKNOWN' | string; size?: 'sm' | 'md' | 'lg'; title?: string }) {
  const t = (type in RESIN ? type : 'UNKNOWN') as PlasticType | 'UNKNOWN';
  return (
    <span
      title={title ?? RESIN[t].name}
      className={cx(
        'inline-flex items-center gap-1.5 rounded border border-line bg-surface text-ink font-semibold num whitespace-nowrap',
        size === 'sm' && 'h-6 pl-1 pr-2 text-[12px]',
        size === 'md' && 'h-7 pl-1.5 pr-2.5 text-[13px]',
        size === 'lg' && 'h-10 pl-2 pr-3.5 text-[17px]',
      )}
      style={{ boxShadow: `inset 3px 0 0 ${RESIN[t].color}` }}
    >
      <ResinMark type={t} size={size === 'lg' ? 24 : size === 'sm' ? 15 : 18} />
      {t}
    </span>
  );
}

/** Confidence as a segmented gauge with an honest label. */
export function ConfidenceMeter({ value, band, threshold = 0.8 }: { value: number | null; band: string | null; threshold?: number }) {
  if (value === null) return <span className="text-muted text-sm">No model answer</span>;
  const pctV = Math.round(value * 100);
  const color = band === 'HIGH' ? 'bg-accent' : band === 'MEDIUM' ? 'bg-amber' : 'bg-danger';
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="num text-[28px] font-medium leading-none">{pctV}%</span>
        <Badge tone={band === 'HIGH' ? 'accent' : band === 'MEDIUM' ? 'amber' : 'danger'}>{band?.toLowerCase()} confidence</Badge>
      </div>
      <div className="relative mt-3 h-2 rounded-full bg-sunken overflow-hidden" role="meter" aria-valuenow={pctV} aria-valuemin={0} aria-valuemax={100} aria-label="Model confidence">
        <div className={cx('h-full rounded-full transition-all', color)} style={{ width: `${pctV}%` }} />
        <div className="absolute top-0 bottom-0 w-px bg-ink/50" style={{ left: `${threshold * 100}%` }} title={`Review threshold ${threshold * 100}%`} />
      </div>
      <p className="text-[11px] text-muted mt-1.5">
        The model's self-estimate, not a measured probability. Below {Math.round(threshold * 100)}% a person must confirm the type.
      </p>
    </div>
  );
}

/** The signature custody strip: every station from listed to recycled. */
export function CustodyStrip({ status, timeline, compact }: { status: ListingStatus; timeline?: AuditEvent[]; compact?: boolean }) {
  const terminalBad = status === 'REJECTED' || status === 'CANCELLED';
  const reachedIdx = (() => {
    if (status === 'REJECTED') return CUSTODY.findIndex((c) => c.status === 'RECEIVED');
    if (status === 'CANCELLED') {
      const last = [...(timeline ?? [])].reverse().find((e) => e.toStatus && e.toStatus !== 'CANCELLED');
      return Math.max(0, CUSTODY.findIndex((c) => c.status === last?.toStatus));
    }
    return CUSTODY.findIndex((c) => c.status === status);
  })();
  const when = (s: ListingStatus) => [...(timeline ?? [])].reverse().find((e) => e.toStatus === s)?.at;

  if (compact) {
    return (
      <div className="flex items-center gap-[3px]" aria-label={`Progress: ${STATUS_LABEL[status]}`}>
        {CUSTODY.map((c, i) => (
          <span
            key={c.status}
            title={c.label}
            className={cx(
              'h-1.5 flex-1 rounded-full min-w-[10px]',
              i < reachedIdx || (i === reachedIdx && !terminalBad) ? (status === 'RECYCLED' ? 'bg-accent' : 'bg-ink/70') : 'bg-line',
              i === reachedIdx && terminalBad && 'bg-danger',
            )}
          />
        ))}
      </div>
    );
  }
  return (
    <ol className="grid grid-cols-4 sm:grid-cols-8 gap-y-4" aria-label="Chain of custody">
      {CUSTODY.map((c, i) => {
        const done = i < reachedIdx || (i === reachedIdx && !terminalBad);
        const current = i === reachedIdx;
        const bad = current && terminalBad;
        const at = when(c.status);
        return (
          <li key={c.status} className="relative flex flex-col items-center text-center px-1">
            {i > 0 && <span className={cx('absolute top-[11px] right-1/2 w-full h-[2px]', i <= reachedIdx ? 'bg-ink/60' : 'bg-line')} aria-hidden />}
            <span
              className={cx(
                'relative z-10 h-6 w-6 rounded-full grid place-items-center border-2',
                bad ? 'bg-danger border-danger text-white' : done ? (c.status === 'RECYCLED' ? 'bg-accent border-accent text-white' : 'bg-ink border-ink text-surface') : 'bg-surface border-line text-muted',
                current && !bad && 'ring-4 ring-accent/20',
              )}
            >
              {bad ? <X className="h-3.5 w-3.5" /> : done ? <Check className="h-3.5 w-3.5" /> : <CircleDot className="h-3 w-3" />}
            </span>
            <span className={cx('mt-1.5 text-[12px] font-medium', done || bad ? 'text-ink' : 'text-muted')}>
              {bad ? STATUS_LABEL[status] : c.label}
            </span>
            <span className="text-[11px] text-muted num">{at ? dateTime(at) : ' '}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function EventTimeline({ events, showEntity }: { events: AuditEvent[]; showEntity?: boolean }) {
  if (events.length === 0) return <p className="text-sm text-muted px-5 py-4">No events recorded yet.</p>;
  return (
    <ol className="relative px-5 py-4">
      {events.map((e, i) => {
        const bad = e.action.includes('reject') || e.action.includes('decline') || e.action.includes('cancel') || /MISMATCH|exceeds/.test(e.note ?? '');
        return (
          <li key={e.id} className="relative pl-6 pb-4 last:pb-0">
            {i < events.length - 1 && <span className="absolute left-[5px] top-3 bottom-0 w-px bg-line" aria-hidden />}
            <span className={cx('absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 bg-surface', bad ? 'border-danger' : e.toStatus === 'RECYCLED' ? 'border-accent bg-accent' : 'border-ink/60')} aria-hidden />
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-medium">{ACTION_LABEL[e.action] ?? e.action}</span>
              {showEntity && e.entityType === 'listing' && <span className="text-[11px] text-muted">listing</span>}
              <span className="text-[12px] text-muted num">{dateTime(e.at)}</span>
            </div>
            <div className="text-[12px] text-muted">
              {e.actorName}
              {e.actorRole && e.actorRole !== 'SYSTEM' && <span className="lowercase"> · {e.actorRole}</span>}
            </div>
            {e.note && <p className={cx('text-[13px] mt-0.5', bad ? 'text-danger' : 'text-ink2')}>{e.note}</p>}
          </li>
        );
      })}
    </ol>
  );
}

function ScoreBar({ c, weights }: { c: MatchCandidate; weights: MatchResult['weights'] }) {
  const parts = [
    { k: 'Distance', v: c.breakdown.distance, max: weights.distance, cls: 'bg-ink' },
    { k: 'Capacity', v: c.breakdown.capacity, max: weights.capacity, cls: 'bg-info' },
    { k: 'Reliability', v: c.breakdown.reliability, max: weights.reliability, cls: 'bg-accent' },
    { k: 'Availability', v: c.breakdown.availability, max: weights.availability, cls: 'bg-amber' },
  ];
  return (
    <div>
      <div className="flex h-2 rounded-full overflow-hidden bg-sunken" aria-hidden>
        {parts.map((p) => (
          <span key={p.k} className={p.cls} style={{ width: `${p.v}%` }} />
        ))}
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1 mt-2 text-[11px] text-muted">
        {parts.map((p) => (
          <div key={p.k} className="flex items-center gap-1.5">
            <span className={cx('h-2 w-2 rounded-sm', p.cls)} aria-hidden />
            <dt>{p.k}</dt>
            <dd className="num text-ink ml-auto sm:ml-0">
              {p.v}/{p.max}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function MatchList({
  result,
  actionLabel,
  onPick,
  busyId,
  emptyText,
}: {
  result: MatchResult;
  actionLabel?: string;
  onPick?: (c: MatchCandidate) => void;
  busyId?: string | null;
  emptyText: string;
}) {
  return (
    <div>
      {result.candidates.length === 0 && <p className="px-5 py-4 text-sm text-danger">{emptyText}</p>}
      <ul className="divide-y divide-line">
        {result.candidates.map((c, i) => {
          const top = result.recommended?.partnerId === c.partnerId;
          return (
            <li key={c.partnerId} className={cx('px-5 py-4', top && 'bg-accent-soft/40')}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="num text-[13px] text-muted w-5 pt-0.5">{i + 1}.</div>
                <div className="flex-1 min-w-[200px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{c.orgName}</span>
                    {top && <Badge tone="accent">Recommended</Badge>}
                    {c.needsPooling && <Badge tone="amber">Needs pooling</Badge>}
                  </div>
                  <div className="text-[12px] text-muted mt-0.5">
                    {c.areaName} · <span className="num">{c.distanceKm} km</span> · {c.quantityFit} · {c.reliabilityPct}% completion
                  </div>
                </div>
                <div className="text-right">
                  <div className="num text-[22px] font-medium leading-none">{c.score}</div>
                  <div className="text-[11px] text-muted">match score</div>
                </div>
                {onPick && (
                  <Button size="sm" variant={top ? 'primary' : 'secondary'} onClick={() => onPick(c)} loading={busyId === c.partnerId} disabled={!!busyId || c.needsPooling}>
                    {actionLabel}
                  </Button>
                )}
              </div>
              <div className="pl-8 mt-3">
                <ScoreBar c={c} weights={result.weights} />
                <p className="text-[12px] text-ink2 mt-2">Why: {c.explanation}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {result.excluded.length > 0 && (
        <details className="border-t border-line">
          <summary className="px-5 py-3 text-[13px] text-muted cursor-pointer hover:text-ink">
            {result.excluded.length} partner{result.excluded.length > 1 ? 's' : ''} excluded, with reasons
          </summary>
          <ul className="px-5 pb-4 space-y-2">
            {result.excluded.map((e) => (
              <li key={e.partnerId} className="text-[13px] flex flex-wrap gap-x-2">
                <span className="font-medium">{e.orgName}</span>
                <span className="text-muted num">{e.distanceKm} km</span>
                <span className="text-danger w-full sm:w-auto">{e.reasons.join(' · ')}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
