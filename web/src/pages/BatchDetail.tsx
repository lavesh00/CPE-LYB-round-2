import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardCheck, Recycle } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EventTimeline, MatchList, ResinChip } from '../components/domain';
import { QrLabel } from '../components/QrLabel';
import { RecyclingPanel } from '../components/RecyclingPanel';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  cx,
  ErrorState,
  Field,
  Input,
  KV,
  LoadingBlock,
  Notice,
  SampleTag,
  Select,
  StatusPill,
  Table,
  Td,
  Textarea,
  Th,
  useToast,
} from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateTime, kg } from '../lib/format';
import { PLASTIC_TYPES, type BatchDetail, type MatchResult, type PlasticType } from '../lib/types';

function IntakeForm({ b, onDone }: { b: BatchDetail; onDone: () => void }) {
  const toast = useToast();
  const [verifiedType, setVerifiedType] = useState<PlasticType>(b.plasticType);
  const [receivedKg, setReceivedKg] = useState(String(b.totalKg));
  const [grade, setGrade] = useState('A');
  const [contamination, setContamination] = useState('1');
  const [decision, setDecision] = useState<'ACCEPTED' | 'PARTIAL' | 'REJECTED'>('ACCEPTED');
  const [acceptedKg, setAcceptedKg] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () =>
      api.post(`/batches/${b.id}/receive`, {
        verifiedType,
        receivedKg: Number(receivedKg),
        qualityGrade: grade,
        contaminationPct: Number(contamination),
        decision,
        acceptedKg: decision === 'REJECTED' ? undefined : decision === 'ACCEPTED' ? Number(acceptedKg || receivedKg) : Number(acceptedKg),
        rejectReason: decision === 'REJECTED' ? rejectReason : undefined,
        notes: notes || undefined,
      }),
    onSuccess: () => {
      toast('success', decision === 'REJECTED' ? 'Batch rejected. Collector and generators notified.' : 'Intake recorded. Confirm recycling once processed.');
      onDone();
    },
    onError: (e) => toast('error', (e as Error).message),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const x: Record<string, string> = {};
    const r = Number(receivedKg);
    if (!(r > 0)) x.received = 'Enter the weighed quantity';
    const c = Number(contamination);
    if (Number.isNaN(c) || c < 0 || c > 100) x.contamination = '0 to 100';
    if (decision === 'PARTIAL' && !(Number(acceptedKg) > 0 && Number(acceptedKg) < r)) x.accepted = 'Must be more than 0 and less than received';
    if (decision === 'REJECTED' && rejectReason.trim().length < 3) x.reject = 'Give a reason';
    setErr(x);
    if (Object.keys(x).length === 0) m.mutate();
  };
  const variance = Number(receivedKg) > 0 ? Math.round(((Number(receivedKg) - b.totalKg) / b.totalKg) * 1000) / 10 : 0;
  return (
    <form onSubmit={submit} className="p-5 space-y-4" noValidate>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Verified plastic type" htmlFor="vt" hint={`Declared: ${b.plasticType}`}>
          <Select id="vt" value={verifiedType} onChange={(e) => setVerifiedType(e.target.value as PlasticType)}>
            {PLASTIC_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Received weight (kg)" htmlFor="rk" error={err.received} hint={`Collector recorded ${kg(b.totalKg)}${variance ? ` (${variance > 0 ? '+' : ''}${variance}%)` : ''}`}>
          <Input id="rk" type="number" step="0.1" value={receivedKg} onChange={(e) => setReceivedKg(e.target.value)} />
        </Field>
        <Field label="Quality grade" htmlFor="gr" hint="A clean · B minor contamination · C heavy">
          <Select id="gr" value={grade} onChange={(e) => setGrade(e.target.value)}>
            <option>A</option>
            <option>B</option>
            <option>C</option>
          </Select>
        </Field>
        <Field label="Contamination (%)" htmlFor="ct" error={err.contamination}>
          <Input id="ct" type="number" step="0.1" min={0} max={100} value={contamination} onChange={(e) => setContamination(e.target.value)} />
        </Field>
      </div>
      {verifiedType !== b.plasticType && (
        <Notice tone="amber" title="Type mismatch will be recorded">
          Declared {b.plasticType}, verified {verifiedType}. Generators earn no points for mismatched material and the AI accuracy record is updated.
        </Notice>
      )}
      <div>
        <p className="text-[13px] font-medium text-ink2 mb-2">Decision</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {(['ACCEPTED', 'PARTIAL', 'REJECTED'] as const).map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={decision === d}
              onClick={() => setDecision(d)}
              className={cx(
                'h-10 rounded border text-sm font-medium',
                decision === d ? (d === 'REJECTED' ? 'border-danger bg-danger-soft text-danger' : 'border-accent bg-accent-soft text-accent-strong') : 'border-line bg-surface text-muted',
              )}
            >
              {d === 'ACCEPTED' ? 'Accept all' : d === 'PARTIAL' ? 'Accept part' : 'Reject'}
            </button>
          ))}
        </div>
      </div>
      {decision === 'PARTIAL' && (
        <Field label="Accepted weight (kg)" htmlFor="ak" error={err.accepted}>
          <Input id="ak" type="number" step="0.1" value={acceptedKg} onChange={(e) => setAcceptedKg(e.target.value)} />
        </Field>
      )}
      {decision === 'REJECTED' && (
        <Field label="Reason for rejection" htmlFor="rr" error={err.reject}>
          <Textarea id="rr" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} maxLength={300} />
        </Field>
      )}
      <Field label="Intake notes" htmlFor="nt" hint="Optional">
        <Input id="nt" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </Field>
      <Button type="submit" variant={decision === 'REJECTED' ? 'danger' : 'primary'} loading={m.isPending} icon={<ClipboardCheck className="h-4 w-4" />}>
        {decision === 'REJECTED' ? 'Reject batch' : 'Record intake'}
      </Button>
    </form>
  );
}

function RecycleForm({ b, onDone }: { b: BatchDetail; onDone: () => void }) {
  const toast = useToast();
  const [out, setOut] = useState('');
  const m = useMutation({
    mutationFn: () => api.post(`/batches/${b.id}/recycle`, { outputKg: Number(out) }),
    onSuccess: () => {
      toast('success', 'Recycling confirmed. Impact and generator rewards updated.');
      onDone();
    },
    onError: (e) => toast('error', (e as Error).message),
  });
  const y = Number(out) > 0 && b.acceptedKg ? Math.round((Number(out) / b.acceptedKg) * 1000) / 10 : null;
  return (
    <div className="p-5 space-y-4">
      <p className="text-sm text-muted">
        Accepted at intake: <span className="num text-ink">{kg(b.acceptedKg)}</span>. Enter the recycled output (flake, pellet or regrind) produced from it.
      </p>
      <Field label="Recycled output (kg)" htmlFor="out" hint={y !== null ? `Yield ${y}% of accepted material` : undefined}>
        <Input id="out" type="number" step="0.1" value={out} onChange={(e) => setOut(e.target.value)} />
      </Field>
      <Button disabled={!(Number(out) > 0)} loading={m.isPending} icon={<Recycle className="h-4 w-4" />} onClick={() => m.mutate()}>
        Confirm recycled
      </Button>
    </div>
  );
}

export function BatchDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const role = user!.role;
  const q = useQuery({ queryKey: ['batch', id], queryFn: () => api.get<BatchDetail>(`/batches/${id}`), refetchInterval: 15_000 });
  const canDispatch = q.data?.allowedActions.includes('dispatch');
  const matches = useQuery({ queryKey: ['batch-matches', id], queryFn: () => api.get<MatchResult>(`/batches/${id}/matches`), enabled: !!canDispatch });
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries();

  if (q.isLoading) return <LoadingBlock rows={8} />;
  if (q.error || !q.data) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const b = q.data;
  const listingBase = role === 'COLLECTOR' ? '/collector/listings' : role === 'ADMIN' ? '/admin/listings' : null;
  const back = role === 'COLLECTOR' ? '/collector/batches' : role === 'RECYCLER' ? '/recycler' : '/admin/operations';

  return (
    <div className="fade-in space-y-5">
      <Link to={back} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <div className="flex flex-wrap items-center gap-2.5">
        <ResinChip type={b.plasticType} size="lg" />
        <h1 className="num text-[24px] font-semibold">{b.code}</h1>
        <StatusPill status={b.status} />
        {b.isSample && <SampleTag />}
      </div>
      {b.exceptions.length > 0 && (
        <Notice tone="danger" title="Exceptions">
          {b.exceptions.join(' · ')}
        </Notice>
      )}

      <div className="grid lg:grid-cols-[1fr_400px] gap-5 items-start">
        <div className="space-y-5 min-w-0">
          {b.status !== 'OPEN' && <RecyclingPanel b={b} />}
          {canDispatch && (
            <Card>
              <CardHeader title="Choose a recycler" subtitle="Only recyclers that accept this type, are in range, have capacity and whose minimum lot this batch meets." />
              {matches.isLoading ? (
                <LoadingBlock />
              ) : matches.error ? (
                <ErrorState error={matches.error} />
              ) : (
                <MatchList
                  result={matches.data!}
                  actionLabel="Dispatch"
                  busyId={busy}
                  onPick={async (c) => {
                    setBusy(c.partnerId);
                    try {
                      await api.post(`/batches/${b.id}/dispatch`, { recyclerId: c.partnerId });
                      toast('success', `Dispatched to ${c.orgName}`);
                      refresh();
                    } catch (e) {
                      toast('error', (e as Error).message);
                    } finally {
                      setBusy(null);
                    }
                  }}
                  emptyText="No recycler can take this batch yet. Pool more pickups of this type to reach a minimum lot."
                />
              )}
            </Card>
          )}
          {b.allowedActions.includes('receive') && (
            <Card>
              <CardHeader title="Intake verification" subtitle="Weigh, inspect and grade the material. This is the ground truth for impact, rewards and AI accuracy." />
              <IntakeForm b={b} onDone={refresh} />
            </Card>
          )}
          {b.allowedActions.includes('recycle') && (
            <Card>
              <CardHeader title="Confirm recycling" />
              <RecycleForm b={b} onDone={refresh} />
            </Card>
          )}

          <Card>
            <CardHeader title="Batch summary" />
            <dl className="grid grid-cols-2 md:grid-cols-4 gap-5 p-5">
              <KV label="Collected" mono>
                {kg(b.totalKg)}
              </KV>
              <KV label="Received" mono>
                {kg(b.receivedKg)}
              </KV>
              <KV label="Accepted" mono>
                {kg(b.acceptedKg)}
              </KV>
              <KV label="Recycled output" mono>
                {kg(b.outputKg)}
              </KV>
              <KV label="Collector">{b.collector?.orgName}</KV>
              <KV label="Recycler">{b.recycler?.orgName ?? '—'}</KV>
              <KV label="Verified type">{b.verifiedType ? <ResinChip type={b.verifiedType} size="sm" /> : '—'}</KV>
              <KV label="Grade / contamination">
                {b.qualityGrade ? (
                  <>
                    {b.qualityGrade} · <span className="num">{b.contaminationPct}%</span>
                  </>
                ) : (
                  '—'
                )}
              </KV>
              <KV label="Dispatched">{dateTime(b.dispatchedAt)}</KV>
              <KV label="Received at">{dateTime(b.receivedAt)}</KV>
              <KV label="Recycled at">{dateTime(b.recycledAt)}</KV>
              <KV label="Decision">{b.decision ? <Badge tone={b.decision === 'REJECTED' ? 'danger' : b.decision === 'PARTIAL' ? 'amber' : 'accent'}>{b.decision.toLowerCase()}</Badge> : '—'}</KV>
              {b.intakeNotes && (
                <div className="col-span-2 md:col-span-4">
                  <KV label="Intake notes">{b.intakeNotes}</KV>
                </div>
              )}
            </dl>
          </Card>

          <Card>
            <CardHeader title={`Pickups in this batch (${b.listings.length})`} />
            <Table>
              <thead>
                <tr>
                  <Th>Listing</Th>
                  <Th>Source</Th>
                  <Th>Area</Th>
                  <Th right>Estimated</Th>
                  <Th right>Collected</Th>
                  <Th>AI said</Th>
                </tr>
              </thead>
              <tbody>
                {b.listings.map((l) => (
                  <tr key={l.id}>
                    <Td mono>{listingBase ? <Link to={`${listingBase}/${l.id}`} className="hover:text-accent">{l.code}</Link> : l.code}</Td>
                    <Td className="text-[13px]">{l.generator?.orgName}</Td>
                    <Td className="text-[13px]">{l.areaName}</Td>
                    <Td right mono>
                      {kg(l.estimatedKg)}
                    </Td>
                    <Td right mono>
                      {kg(l.actualKg)}
                    </Td>
                    <Td>
                      {l.aiType ? (
                        <span className="text-[12px] num">
                          {l.aiType} {l.aiConfidence !== null && `· ${Math.round(l.aiConfidence * 100)}%`}
                        </span>
                      ) : (
                        <span className="text-muted text-[12px]">manual</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <p className="label-caps mb-3">Batch label</p>
            <QrLabel token={b.qrToken} code={b.code} type={b.plasticType} totalKg={b.totalKg} collector={b.collector?.orgName} createdAt={b.createdAt} />
          </Card>
          <Card>
            <CardHeader title="Chain of custody" subtitle="From each listing to this batch's outcome" />
            <EventTimeline events={b.custody} />
          </Card>
        </div>
      </div>
    </div>
  );
}
