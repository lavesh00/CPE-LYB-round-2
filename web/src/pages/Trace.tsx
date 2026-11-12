import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Brand } from '../components/Layout';
import { EventTimeline, ResinChip } from '../components/domain';
import { Badge, Button, Card, CardHeader, ErrorState, KV, LoadingBlock, Notice, SampleTag, StatusPill } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { date, kg } from '../lib/format';
import type { AuditEvent, BatchStatus, PlasticType } from '../lib/types';

interface Trace {
  access: 'full' | 'public';
  batch: {
    id?: string; code: string; status: BatchStatus; plasticType: PlasticType; verifiedType: PlasticType | null; totalKg: number;
    receivedKg: number | null; acceptedKg: number | null; outputKg: number | null; qualityGrade: string | null; decision: string | null;
    collectorName: string | null; recyclerName: string | null; createdAt: string; recycledAt: string | null; isSample: boolean;
  };
  sources: { code: string; areaName: string; generator: string; plasticType: PlasticType; estimatedKg: number; actualKg: number | null; collectedAt: string | null }[];
  custody: AuditEvent[];
  allowedActions: string[];
}

const STAGES: { key: string; label: string; test: (t: Trace) => boolean }[] = [
  { key: 'classified', label: 'Identified & listed', test: (t) => t.custody.some((e) => e.action === 'listing.created') },
  { key: 'collected', label: 'Collected & weighed', test: (t) => t.custody.some((e) => e.action === 'listing.collect') },
  { key: 'batched', label: 'Batched with QR', test: (t) => t.custody.some((e) => e.action === 'batch.created') },
  { key: 'handover', label: 'Handed over', test: (t) => t.custody.some((e) => e.action === 'batch.dispatch') },
  { key: 'received', label: 'Verified at recycler', test: (t) => t.custody.some((e) => e.action === 'batch.receive' || e.action === 'batch.reject') },
  { key: 'recycled', label: 'Recycled', test: (t) => t.batch.status === 'RECYCLED' },
];

export function TracePage() {
  const { token } = useParams();
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['trace', token, user?.id], queryFn: () => api.get<Trace>(`/trace/${token}`) });
  const t = q.data;
  const manage = t?.batch.id && user && (user.role === 'COLLECTOR' ? `/collector/batches/${t.batch.id}` : user.role === 'RECYCLER' ? `/recycler/batches/${t.batch.id}` : user.role === 'ADMIN' ? `/admin/batches/${t.batch.id}` : null);
  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-line bg-surface">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
          <Brand />
          {!user && (
            <Link to="/login" className="text-[13px] text-accent hover:underline">
              Sign in
            </Link>
          )}
        </div>
      </header>
      <main className="max-w-4xl mx-auto px-4 py-6 space-y-5">
        {q.isLoading ? (
          <LoadingBlock rows={8} />
        ) : q.error || !t ? (
          <ErrorState error={q.error} />
        ) : (
          <>
            <div>
              <p className="label-caps flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5" /> Chain of custody
              </p>
              <div className="flex flex-wrap items-center gap-2.5 mt-2">
                <ResinChip type={t.batch.verifiedType ?? t.batch.plasticType} size="lg" />
                <h1 className="num text-[24px] font-semibold break-all">{t.batch.code}</h1>
                <StatusPill status={t.batch.status} />
                {t.batch.isSample && <SampleTag />}
              </div>
            </div>
            {manage && (
              <Link to={manage}>
                <Button icon={<ArrowRight className="h-4 w-4" />}>{user?.role === 'RECYCLER' && t.allowedActions.length ? 'Open intake for this batch' : 'Manage this batch'}</Button>
              </Link>
            )}
            {t.access === 'public' && (
              <Notice>Public view. Organisation names of households and businesses are hidden; participants see full detail after signing in.</Notice>
            )}
            <Card className="p-5">
              <ol className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                {STAGES.map((s, i) => {
                  const ok = s.test(t);
                  const bad = s.key === 'received' && t.batch.status === 'REJECTED';
                  return (
                    <li key={s.key} className={`rounded border p-3 ${bad ? 'border-danger/40 bg-danger-soft' : ok ? 'border-accent/30 bg-accent-soft/50' : 'border-line bg-sunken/40'}`}>
                      <span className="num text-[11px] text-muted">0{i + 1}</span>
                      <p className={`text-[13px] font-medium mt-1 ${bad ? 'text-danger' : ok ? 'text-ink' : 'text-muted'}`}>{bad ? 'Rejected at recycler' : s.label}</p>
                    </li>
                  );
                })}
              </ol>
            </Card>
            <Card>
              <CardHeader title="Outcome" />
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-5 p-5">
                <KV label="Collected" mono>
                  {kg(t.batch.totalKg)}
                </KV>
                <KV label="Received" mono>
                  {kg(t.batch.receivedKg)}
                </KV>
                <KV label="Accepted" mono>
                  {kg(t.batch.acceptedKg)}
                </KV>
                <KV label="Recycled output" mono>
                  {kg(t.batch.outputKg)}
                </KV>
                <KV label="Collector">{t.batch.collectorName ?? '—'}</KV>
                <KV label="Recycler">{t.batch.recyclerName ?? '—'}</KV>
                <KV label="Verified type">
                  {t.batch.verifiedType ? (
                    <span className="inline-flex items-center gap-1.5">
                      <ResinChip type={t.batch.verifiedType} size="sm" />
                      {t.batch.verifiedType !== t.batch.plasticType && <Badge tone="danger">declared {t.batch.plasticType}</Badge>}
                    </span>
                  ) : (
                    '—'
                  )}
                </KV>
                <KV label="Recycled on">{date(t.batch.recycledAt)}</KV>
              </dl>
            </Card>
            <Card>
              <CardHeader title={`Sources (${t.sources.length})`} />
              <ul className="divide-y divide-line">
                {t.sources.map((s) => (
                  <li key={s.code} className="px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="num w-28">{s.code}</span>
                    <span className="flex-1 min-w-[160px]">{s.generator}</span>
                    <span className="text-muted">{s.areaName}</span>
                    <span className="num w-24 text-right">{kg(s.actualKg)}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <CardHeader title="Every recorded event" subtitle="Append-only audit trail" />
              <EventTimeline events={t.custody} showEntity />
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
