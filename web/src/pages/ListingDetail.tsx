import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, Check, QrCode, Scale, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConfidenceMeter, CustodyStrip, EventTimeline, MatchList, ResinChip } from '../components/domain';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  ErrorState,
  Field,
  Input,
  KV,
  LoadingBlock,
  Notice,
  SampleTag,
  StatusPill,
  Textarea,
  useToast,
} from '../components/ui';
import { api, fetchImage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { date, dateTime, isoLocal, kg, STATUS_LABEL } from '../lib/format';
import type { Classification, ListingDetail, MatchResult } from '../lib/types';

const CONFIRMED_LABEL: Record<string, string> = {
  AI_ACCEPTED: 'AI suggestion accepted',
  HUMAN_CONFIRMED: 'Confirmed by person after review',
  HUMAN_OVERRIDE: 'Person overrode the AI',
  MANUAL: 'Chosen manually (AI unavailable)',
};

function Photo({ c }: { c: Classification }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!c.has_image) return;
    let url: string | null = null;
    fetchImage(c.id)
      .then((u) => setSrc((url = u)))
      .catch(() => setFailed(true));
    return () => void (url && URL.revokeObjectURL(url));
  }, [c.id, c.has_image]);
  if (!c.has_image)
    return <div className="h-44 grid place-items-center bg-sunken text-[12px] text-muted text-center px-4">{c.is_sample ? 'Sample record: no photo stored' : 'No photo'}</div>;
  if (failed) return <div className="h-44 grid place-items-center bg-sunken text-[12px] text-muted">Photo unavailable</div>;
  return src ? <img src={src} alt="Listing photo" className="w-full h-56 object-cover" /> : <div className="h-56 skeleton" />;
}

export function ListingDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const role = user!.role;
  const q = useQuery({ queryKey: ['listing', id], queryFn: () => api.get<ListingDetail>(`/listings/${id}`), refetchInterval: 15_000 });
  const l = q.data;
  const showMatches = role === 'GENERATOR' && l?.allowedActions.includes('request');
  const matches = useQuery({
    queryKey: ['matches', id],
    queryFn: () => api.get<{ collectors: MatchResult; recyclers: MatchResult }>(`/listings/${id}/matches`),
    enabled: !!showMatches,
  });
  const [dialog, setDialog] = useState<null | 'decline' | 'cancel' | 'schedule' | 'collect'>(null);
  const [reason, setReason] = useState('');
  const [when, setWhen] = useState('');
  const [actual, setActual] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const act = useMutation({
    mutationFn: ({ action, body }: { action: string; body?: unknown }) => api.post(`/listings/${id}/${action}`, body),
    onSuccess: (_, v) => {
      const msg: Record<string, string> = {
        request: 'Pickup requested',
        claim: 'Listing claimed, it is now in your queue',
        accept: 'Request accepted. Schedule the pickup next.',
        decline: 'Request declined. The generator can choose another collector.',
        schedule: 'Pickup scheduled. The generator has been notified.',
        collect: 'Weight recorded. Add it to a batch when ready.',
        cancel: 'Listing cancelled',
      };
      toast('success', msg[v.action] ?? 'Done');
      setDialog(null);
      setReason('');
      qc.invalidateQueries();
    },
    onError: (e) => toast('error', (e as Error).message),
  });

  if (q.isLoading) return <LoadingBlock rows={8} />;
  if (q.error || !l) return <ErrorState error={q.error} retry={() => q.refetch()} />;

  const back = role === 'GENERATOR' ? '/generator' : role === 'COLLECTOR' ? '/collector' : role === 'ADMIN' ? '/admin/operations' : '/recycler';
  const batchLink = l.batch && (role === 'COLLECTOR' ? `/collector/batches/${l.batch.id}` : role === 'RECYCLER' ? `/recycler/batches/${l.batch.id}` : role === 'ADMIN' ? `/admin/batches/${l.batch.id}` : `/trace/${l.batch.qrToken}`);
  const variance = actual && Number(actual) > 0 ? Math.round(((Number(actual) - l.estimatedKg) / l.estimatedKg) * 1000) / 10 : null;
  const has = (a: string) => l.allowedActions.includes(a as never);
  const winStart = new Date(l.pickupFrom);
  winStart.setHours(9, 0, 0, 0);

  return (
    <div className="fade-in space-y-5">
      <Link to={back} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <ResinChip type={l.plasticType} size="lg" />
          <h1 className="num text-[24px] font-semibold">{l.code}</h1>
          <StatusPill status={l.status} />
          {l.isSample && <SampleTag />}
        </div>
        <div className="flex flex-wrap gap-2">
          {has('claim') && (
            <Button loading={act.isPending} onClick={() => act.mutate({ action: 'claim' })} icon={<Check className="h-4 w-4" />}>
              Take this pickup
            </Button>
          )}
          {has('accept') && (
            <Button loading={act.isPending} onClick={() => act.mutate({ action: 'accept' })} icon={<Check className="h-4 w-4" />}>
              Accept request
            </Button>
          )}
          {has('schedule') && (
            <Button
              variant={l.status === 'SCHEDULED' ? 'secondary' : 'primary'}
              icon={<CalendarClock className="h-4 w-4" />}
              onClick={() => {
                setWhen(isoLocal(l.scheduledFor ? new Date(l.scheduledFor) : winStart < new Date() ? new Date(Date.now() + 3600_000) : winStart));
                setDialog('schedule');
              }}
            >
              {l.status === 'SCHEDULED' ? 'Reschedule' : 'Schedule pickup'}
            </Button>
          )}
          {has('collect') && (
            <Button icon={<Scale className="h-4 w-4" />} onClick={() => (setActual(''), setDialog('collect'))}>
              Record collected weight
            </Button>
          )}
          {has('decline') && (
            <Button variant="danger" icon={<X className="h-4 w-4" />} onClick={() => setDialog('decline')}>
              Decline
            </Button>
          )}
          {has('cancel') && (
            <Button variant="danger" onClick={() => setDialog('cancel')}>
              Cancel listing
            </Button>
          )}
        </div>
      </div>

      <Card className="px-3 sm:px-5 py-5">
        <CustodyStrip status={l.status} timeline={l.timeline} />
      </Card>

      {l.exceptions.length > 0 && (
        <Notice tone="danger" title="Exceptions on this listing">
          <ul className="list-disc pl-4">
            {l.exceptions.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Notice>
      )}
      {l.status === 'REQUESTED' && role === 'GENERATOR' && (
        <Notice title={`Waiting for ${l.collector?.orgName} to accept`}>You will be notified when they accept or decline.</Notice>
      )}

      {showMatches && (
        <Card>
          <CardHeader title="Choose a collector" subtitle="Ranked by the matching engine. Each score is explained." />
          {matches.isLoading ? (
            <LoadingBlock rows={4} />
          ) : matches.error ? (
            <ErrorState error={matches.error} />
          ) : (
            <MatchList
              result={matches.data!.collectors}
              actionLabel="Request pickup"
              busyId={busyId}
              onPick={async (c) => {
                setBusyId(c.partnerId);
                await act.mutateAsync({ action: 'request', body: { collectorId: c.partnerId } }).catch(() => undefined);
                setBusyId(null);
              }}
              emptyText="No collector can take this listing right now. Plant X can see it in the unmatched-supply view."
            />
          )}
        </Card>
      )}

      <div className="grid lg:grid-cols-[1fr_340px] gap-5 items-start">
        <div className="space-y-5 min-w-0">
          <Card>
            <CardHeader title="Pickup details" />
            <dl className="grid grid-cols-2 md:grid-cols-3 gap-5 p-5">
              <KV label="Estimated" mono>
                {kg(l.estimatedKg)}
              </KV>
              <KV label="Collected weight" mono>
                {l.actualKg !== null ? kg(l.actualKg) : '—'}
                {l.weightVariancePct !== null && (
                  <span className={Math.abs(l.weightVariancePct) > 15 ? 'text-danger ml-1.5' : 'text-muted ml-1.5'}>
                    ({l.weightVariancePct > 0 ? '+' : ''}
                    {l.weightVariancePct}%)
                  </span>
                )}
              </KV>
              <KV label="Pickup window">
                {date(l.pickupFrom)} – {date(l.pickupTo)}
              </KV>
              <KV label="Scheduled for">{dateTime(l.scheduledFor)}</KV>
              <KV label="Generator">
                {l.generator?.orgName}
                <span className="block text-[12px] text-muted">{l.generator?.orgType}</span>
              </KV>
              <KV label="Area">{l.areaName}</KV>
              <KV label="Collector">{l.collector?.orgName ?? '—'}</KV>
              {l.address && <KV label="Address">{l.address}</KV>}
              {l.notes && (
                <div className="col-span-2 md:col-span-3">
                  <KV label="Notes">{l.notes}</KV>
                </div>
              )}
            </dl>
          </Card>

          {l.batch && (
            <Card>
              <CardHeader
                title="Batch and recycler"
                subtitle="This pickup travels with others of the same type under one QR label."
                action={
                  batchLink && (
                    <Link to={batchLink}>
                      <Button size="sm" variant="secondary" icon={<QrCode className="h-4 w-4" />}>
                        {role === 'GENERATOR' ? 'Trace' : 'Open batch'}
                      </Button>
                    </Link>
                  )
                }
              />
              <dl className="grid grid-cols-2 md:grid-cols-4 gap-5 p-5">
                <KV label="Batch" mono>
                  {l.batch.code}
                </KV>
                <KV label="Batch status">{STATUS_LABEL[l.batch.status]}</KV>
                <KV label="Recycler">{l.batch.recyclerName ?? '—'}</KV>
                <KV label="Verified type">
                  {l.batch.verifiedType ? <ResinChip type={l.batch.verifiedType} size="sm" /> : '—'}
                </KV>
                <KV label="Received" mono>
                  {kg(l.batch.receivedKg)}
                </KV>
                <KV label="Accepted" mono>
                  {kg(l.batch.acceptedKg)}
                </KV>
                <KV label="Grade">{l.batch.qualityGrade ?? '—'}</KV>
                <KV label="Recycled output" mono>
                  {kg(l.batch.outputKg)}
                </KV>
              </dl>
            </Card>
          )}

          <Card>
            <CardHeader title="Activity" subtitle="Every status change, who made it and when. Records cannot be edited." />
            <EventTimeline events={l.timeline} />
          </Card>
        </div>

        {l.classification && (
          <Card className="overflow-hidden">
            <Photo c={l.classification} />
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="label-caps">Identification</span>
                {l.classification.is_sample && <SampleTag />}
              </div>
              {l.classification.status === 'OK' ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] text-muted">AI suggested</span>
                    <ResinChip type={l.classification.plastic_type ?? 'UNKNOWN'} size="sm" />
                  </div>
                  <ConfidenceMeter value={l.classification.confidence} band={l.classification.confidence_band} />
                </>
              ) : (
                <Notice tone="amber">AI was unavailable. Type chosen manually.</Notice>
              )}
              <div className="border-t border-line pt-3">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] text-muted">Listed as</span>
                  <ResinChip type={l.plasticType} size="sm" />
                </div>
                {l.classification.confirmed_by && (
                  <Badge tone={l.classification.confirmed_by === 'AI_ACCEPTED' ? 'accent' : 'amber'} className="mt-2">
                    {CONFIRMED_LABEL[l.classification.confirmed_by]}
                  </Badge>
                )}
              </div>
            </div>
          </Card>
        )}
      </div>

      <Dialog
        open={dialog === 'decline' || dialog === 'cancel'}
        onClose={() => setDialog(null)}
        title={dialog === 'decline' ? 'Decline this pickup' : 'Cancel this listing'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Keep it
            </Button>
            <Button variant="danger" disabled={reason.trim().length < 3} loading={act.isPending} onClick={() => act.mutate({ action: dialog!, body: { reason } })}>
              {dialog === 'decline' ? 'Decline' : 'Cancel listing'}
            </Button>
          </>
        }
      >
        <Field label="Reason" htmlFor="reason" hint="Shared with the other party and kept in the audit trail">
          <Textarea id="reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Dialog>

      <Dialog
        open={dialog === 'schedule'}
        onClose={() => setDialog(null)}
        title="Schedule pickup"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Close
            </Button>
            <Button disabled={!when} loading={act.isPending} onClick={() => act.mutate({ action: 'schedule', body: { scheduledFor: new Date(when).toISOString() } })}>
              Confirm slot
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted mb-3">
          Generator is available {date(l.pickupFrom)} – {date(l.pickupTo)}.
        </p>
        <Field label="Date and time" htmlFor="when">
          <Input id="when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </Field>
      </Dialog>

      <Dialog
        open={dialog === 'collect'}
        onClose={() => setDialog(null)}
        title="Record collected weight"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Close
            </Button>
            <Button disabled={!actual || Number(actual) <= 0} loading={act.isPending} onClick={() => act.mutate({ action: 'collect', body: { actualKg: Number(actual) } })}>
              Save weight
            </Button>
          </>
        }
      >
        <Field label="Weighed at pickup (kg)" htmlFor="actual" hint={`Generator estimated ${kg(l.estimatedKg)}`}>
          <Input id="actual" type="number" inputMode="decimal" step="0.1" min="0.1" value={actual} onChange={(e) => setActual(e.target.value)} autoFocus />
        </Field>
        {variance !== null && Math.abs(variance) > 15 && (
          <div className="mt-3">
            <Notice tone="amber" title={`${variance > 0 ? '+' : ''}${variance}% against the estimate`}>
              Differences above 15% are flagged as an exception for Plant X to review. Record the true weight.
            </Notice>
          </div>
        )}
      </Dialog>
    </div>
  );
}
