import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, CalendarClock, ClipboardList, Inbox, MapPin, PackagePlus, Truck } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ResinChip } from '../components/domain';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  cx,
  EmptyState,
  ErrorState,
  LoadingBlock,
  Notice,
  PageHeader,
  SampleTag,
  StatTile,
  StatusPill,
  Table,
  Tabs,
  Td,
  Th,
  useToast,
} from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago, dateTime, kg, shortDate } from '../lib/format';
import type { BatchSummary, ListingSummary, MatchCandidate, PlasticType } from '../lib/types';
import { ListingRows } from './Generator';

const MapView = lazy(() => import('../components/MapView'));

function QueueSection({ title, hint, rows, icon }: { title: string; hint: string; rows: ListingSummary[]; icon: React.ReactNode }) {
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2">{icon}{title} <span className="num text-muted text-[13px]">{rows.length}</span></span>} subtitle={hint} />
      {rows.length === 0 ? (
        <p className="px-5 py-5 text-sm text-muted">Nothing here.</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((l) => (
            <li key={l.id}>
              <Link to={`/collector/listings/${l.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-sunken/50">
                <ResinChip type={l.plasticType} size="sm" />
                <div className="min-w-[180px] flex-1">
                  <div className="text-sm font-medium">{l.generator?.orgName}</div>
                  <div className="text-[12px] text-muted">
                    {l.areaName} · <span className="num">{l.code}</span>
                  </div>
                </div>
                <div className="num text-sm w-24 text-right">{kg(l.actualKg ?? l.estimatedKg)}</div>
                <div className="text-[12px] text-muted w-40">
                  {l.status === 'SCHEDULED' ? `Pickup ${dateTime(l.scheduledFor)}` : l.status === 'COLLECTED' ? `Collected ${ago(l.collectedAt)}` : `Window ${shortDate(l.pickupFrom)}–${shortDate(l.pickupTo)}`}
                </div>
                <StatusPill status={l.status} />
                {l.exceptions.length > 0 && <Badge tone="danger">{l.exceptions[0]}</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function CollectorQueue() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['collector', 'queue'], queryFn: () => api.get<ListingSummary[]>('/collector/queue'), refetchInterval: 15_000 });
  const rows = q.data ?? [];
  const by = (s: string) => rows.filter((l) => l.status === s);
  const scheduled = by('SCHEDULED').sort((a, b) => +new Date(a.scheduledFor ?? 0) - +new Date(b.scheduledFor ?? 0));
  const openLoad = rows.filter((l) => ['REQUESTED', 'ACCEPTED', 'SCHEDULED'].includes(l.status)).reduce((s, l) => s + l.estimatedKg, 0);
  const cap = user?.profile?.capacityKg ?? 0;
  return (
    <div className="fade-in">
      <PageHeader
        eyebrow={user?.orgName}
        title="Pickup queue"
        subtitle="Requests to answer, pickups to schedule and weigh, and collected material ready to batch."
        actions={
          <Link to="/collector/nearby">
            <Button variant="secondary" icon={<MapPin className="h-4 w-4" />}>
              Find nearby listings
            </Button>
          </Link>
        }
      />
      {user?.status === 'PENDING' && (
        <div className="mb-4">
          <Notice tone="amber" title="Your account is awaiting verification">
            Plant X verifies new partners before they appear in matches. You can complete your profile meanwhile.
          </Notice>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatTile label="New requests" value={by('REQUESTED').length} icon={<Inbox className="h-4 w-4" />} />
        <StatTile label="To schedule" value={by('ACCEPTED').length} icon={<CalendarClock className="h-4 w-4" />} />
        <StatTile label="Scheduled" value={scheduled.length} sub={scheduled[0] ? `Next: ${dateTime(scheduled[0].scheduledFor)}` : ' '} icon={<Truck className="h-4 w-4" />} />
        <StatTile tone="accent" label="Open workload" value={kg(openLoad)} sub={cap ? `of ${kg(cap)} capacity` : ' '} icon={<ClipboardList className="h-4 w-4" />} />
      </div>
      {q.isLoading ? (
        <LoadingBlock rows={6} />
      ) : q.error ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : (
        <div className="space-y-4">
          <QueueSection title="New requests" hint="Accept or decline. Declining sends the generator back to their matches." rows={by('REQUESTED')} icon={<Inbox className="h-4 w-4 text-amber" />} />
          <QueueSection title="Accepted, to schedule" hint="Pick a slot inside the generator's window." rows={by('ACCEPTED')} icon={<CalendarClock className="h-4 w-4 text-info" />} />
          <QueueSection title="Scheduled pickups" hint="Record the weighed quantity at pickup." rows={scheduled} icon={<Truck className="h-4 w-4 text-info" />} />
          <QueueSection title="Collected, not yet batched" hint="Pool same-type pickups into a QR-labelled batch on the Batches page." rows={by('COLLECTED')} icon={<Boxes className="h-4 w-4 text-accent" />} />
        </div>
      )}
    </div>
  );
}

interface NearbyRow extends ListingSummary {
  match: (MatchCandidate & { excluded?: undefined }) | { excluded: true; reasons: string[] };
}
export function CollectorNearby() {
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['collector', 'nearby'],
    queryFn: () => api.get<{ profile: { lat: number; lng: number; serviceRadiusKm: number; acceptedTypes: PlasticType[] } | null; listings: NearbyRow[] }>('/collector/nearby'),
    refetchInterval: 20_000,
  });
  const [showAll, setShowAll] = useState(false);
  const claim = useMutation({
    mutationFn: (id: string) => api.post(`/listings/${id}/claim`),
    onSuccess: (_, id) => {
      toast('success', 'Listing claimed. Schedule the pickup next.');
      qc.invalidateQueries();
      nav(`/collector/listings/${id}`);
    },
    onError: (e) => toast('error', (e as Error).message),
  });
  const eligible = (q.data?.listings ?? []).filter((l) => !('excluded' in l.match && l.match.excluded));
  const rows = showAll ? q.data?.listings ?? [] : eligible;
  const points = useMemo(() => {
    const p = q.data?.profile;
    const base = p ? [{ id: 'base', lat: p.lat, lng: p.lng, label: 'Your base', kind: 'base' as const }] : [];
    return [
      ...base,
      ...(q.data?.listings ?? []).map((l) => ({
        id: l.id,
        lat: l.lat,
        lng: l.lng,
        type: l.plasticType,
        label: `${l.code} · ${l.plasticType} ${kg(l.estimatedKg)}`,
        sub: `${l.generator?.orgName}, ${l.areaName}`,
        muted: 'excluded' in l.match && !!l.match.excluded,
        onClick: () => nav(`/collector/listings/${l.id}`),
      })),
    ];
  }, [q.data, nav]);

  return (
    <div className="fade-in">
      <PageHeader eyebrow="Nearby" title="Open listings near you" subtitle="Listings waiting for a collector. Faded markers are outside your service area or plastic types." />
      {q.isLoading ? (
        <LoadingBlock rows={6} />
      ) : q.error ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : (
        <div className="grid xl:grid-cols-[1.1fr_1fr] gap-4 items-start">
          <Card className="p-2 xl:sticky xl:top-20">
            <Suspense fallback={<div className="h-[440px] skeleton rounded" />}>
              <MapView points={points} height={440} radius={q.data?.profile ? { lat: q.data.profile.lat, lng: q.data.profile.lng, km: q.data.profile.serviceRadiusKm } : undefined} />
            </Suspense>
            <div className="flex flex-wrap gap-1.5 px-2 py-2">
              {(q.data?.profile?.acceptedTypes ?? []).map((t) => (
                <ResinChip key={t} type={t} size="sm" />
              ))}
              <span className="text-[12px] text-muted self-center ml-1">· dashed ring = your service radius</span>
            </div>
          </Card>
          <Card>
            <CardHeader
              title={`${eligible.length} you can take`}
              subtitle={`${(q.data?.listings.length ?? 0) - eligible.length} other open listings`}
              action={
                <Button size="sm" variant="ghost" onClick={() => setShowAll((s) => !s)}>
                  {showAll ? 'Only mine' : 'Show all'}
                </Button>
              }
            />
            {rows.length === 0 ? (
              <EmptyState icon={<MapPin className="h-5 w-5" />} title="No open listings match you right now" body="New listings appear here as generators publish them." />
            ) : (
              <ul className="divide-y divide-line">
                {rows.map((l) => {
                  const m = l.match;
                  const excluded = 'excluded' in m && m.excluded;
                  return (
                    <li key={l.id} className={cx('px-5 py-4', excluded && 'opacity-70')}>
                      <div className="flex flex-wrap items-center gap-3">
                        <ResinChip type={l.plasticType} size="sm" />
                        <div className="flex-1 min-w-[160px]">
                          <Link to={`/collector/listings/${l.id}`} className="text-sm font-medium hover:text-accent">
                            {l.generator?.orgName}
                          </Link>
                          <div className="text-[12px] text-muted">
                            {l.areaName} · <span className="num">{kg(l.estimatedKg)}</span> · {shortDate(l.pickupFrom)}–{shortDate(l.pickupTo)}
                          </div>
                        </div>
                        {!excluded && 'score' in m && (
                          <div className="text-right">
                            <div className="num text-lg leading-none">{m.score}</div>
                            <div className="text-[11px] text-muted">{m.distanceKm} km</div>
                          </div>
                        )}
                        {!excluded && (
                          <Button size="sm" loading={claim.isPending && claim.variables === l.id} onClick={() => claim.mutate(l.id)}>
                            Take pickup
                          </Button>
                        )}
                      </div>
                      {excluded && <p className="text-[12px] text-danger mt-2">{(m as { reasons: string[] }).reasons.join(' · ')}</p>}
                      {l.isSample && <span className="inline-block mt-2"><SampleTag /></span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

export function BatchRows({ rows, base }: { rows: BatchSummary[]; base: string }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Batch</Th>
          <Th>Type</Th>
          <Th right>Weight</Th>
          <Th>Pickups</Th>
          <Th>Collector</Th>
          <Th>Recycler</Th>
          <Th>Status</Th>
          <Th>Updated</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((b) => (
          <tr key={b.id} className="hover:bg-sunken/40">
            <Td>
              <Link to={`${base}/${b.id}`} className="num font-medium hover:text-accent">
                {b.code}
              </Link>
              <div className="flex gap-1.5 mt-1">
                {b.isSample && <SampleTag />}
                {b.exceptions.length > 0 && <Badge tone="danger">{b.exceptions[0]}</Badge>}
              </div>
            </Td>
            <Td>
              <ResinChip type={b.plasticType} size="sm" />
            </Td>
            <Td right mono>
              {kg(b.totalKg)}
            </Td>
            <Td mono>{b.listingCount}</Td>
            <Td className="text-[13px]">{b.collector?.orgName}</Td>
            <Td className="text-[13px]">{b.recycler?.orgName ?? <span className="text-muted">—</span>}</Td>
            <Td>
              <StatusPill status={b.status} />
            </Td>
            <Td className="text-[13px] text-muted whitespace-nowrap">{ago(b.updatedAt)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function CollectorBatches() {
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const queue = useQuery({ queryKey: ['collector', 'queue'], queryFn: () => api.get<ListingSummary[]>('/collector/queue') });
  const batches = useQuery({ queryKey: ['batches'], queryFn: () => api.get<BatchSummary[]>('/batches'), refetchInterval: 15_000 });
  const [selected, setSelected] = useState<string[]>([]);
  const [tab, setTab] = useState<'active' | 'done'>('active');
  const ready = (queue.data ?? []).filter((l) => l.status === 'COLLECTED' && !l.batchId);
  const groups = ready.reduce<Record<string, ListingSummary[]>>((m, l) => ((m[l.plasticType] ??= []).push(l), m), {});
  const selType = ready.find((l) => selected.includes(l.id))?.plasticType;
  const selKg = ready.filter((l) => selected.includes(l.id)).reduce((s, l) => s + (l.actualKg ?? 0), 0);
  const create = useMutation({
    mutationFn: () => api.post<{ id: string; code: string }>('/batches', { listingIds: selected }),
    onSuccess: (r) => {
      toast('success', `Batch ${r.code} created with a QR label`);
      setSelected([]);
      qc.invalidateQueries();
      nav(`/collector/batches/${r.id}`);
    },
    onError: (e) => toast('error', (e as Error).message),
  });
  const list = (batches.data ?? []).filter((b) => (tab === 'active' ? ['OPEN', 'DISPATCHED', 'RECEIVED'].includes(b.status) : ['RECYCLED', 'REJECTED'].includes(b.status)));

  return (
    <div className="fade-in space-y-5">
      <PageHeader eyebrow="Batches" title="Pool pickups into traceable batches" subtitle="A batch holds one plastic type, gets a QR label, and is matched to a recycler whose minimum lot it meets." />
      <Card>
        <CardHeader
          title="Ready to batch"
          subtitle="Collected material of the same type can be pooled."
          action={
            <Button disabled={selected.length === 0} loading={create.isPending} icon={<PackagePlus className="h-4 w-4" />} onClick={() => create.mutate()}>
              Create batch {selected.length > 0 && <span className="num">({kg(selKg)})</span>}
            </Button>
          }
        />
        {queue.isLoading ? (
          <LoadingBlock />
        ) : ready.length === 0 ? (
          <EmptyState icon={<Boxes className="h-5 w-5" />} title="No collected material waiting" body="After you record a pickup's weight it appears here." />
        ) : (
          <div className="divide-y divide-line">
            {Object.entries(groups).map(([type, ls]) => (
              <div key={type} className="px-5 py-4">
                <div className="flex items-center gap-2 mb-2">
                  <ResinChip type={type} size="sm" />
                  <span className="text-[13px] text-muted num">
                    {ls.length} pickups · {kg(ls.reduce((s, l) => s + (l.actualKg ?? 0), 0))}
                  </span>
                  <button className="ml-auto text-[12px] text-accent hover:underline" onClick={() => setSelected(ls.map((l) => l.id))}>
                    Select all {type}
                  </button>
                </div>
                <ul className="space-y-1">
                  {ls.map((l) => {
                    const disabled = !!selType && selType !== l.plasticType;
                    return (
                      <li key={l.id}>
                        <label className={cx('flex items-center gap-3 p-2 rounded hover:bg-sunken/50 cursor-pointer', disabled && 'opacity-40 cursor-not-allowed')}>
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[rgb(var(--accent))]"
                            disabled={disabled}
                            checked={selected.includes(l.id)}
                            onChange={(e) => setSelected((s) => (e.target.checked ? [...s, l.id] : s.filter((x) => x !== l.id)))}
                          />
                          <span className="num text-[13px] w-24">{l.code}</span>
                          <span className="text-[13px] flex-1 truncate">{l.generator?.orgName}</span>
                          <span className="num text-[13px]">{kg(l.actualKg)}</span>
                          <span className="text-[12px] text-muted w-24 text-right">{ago(l.collectedAt)}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <div className="px-5 pt-2">
          <Tabs value={tab} onChange={setTab} items={[{ value: 'active', label: 'In progress' }, { value: 'done', label: 'Closed' }]} />
        </div>
        {batches.isLoading ? (
          <LoadingBlock />
        ) : batches.error ? (
          <ErrorState error={batches.error} />
        ) : list.length === 0 ? (
          <EmptyState title="No batches here" />
        ) : (
          <BatchRows rows={list} base="/collector/batches" />
        )}
      </Card>
    </div>
  );
}

export function CollectorHistory() {
  const q = useQuery({ queryKey: ['collector', 'history'], queryFn: () => api.get<ListingSummary[]>('/collector/history') });
  return (
    <div className="fade-in">
      <PageHeader eyebrow="History" title="Collection history" subtitle="Every pickup you weighed and where it went." />
      <Card>
        {q.isLoading ? (
          <LoadingBlock rows={6} />
        ) : q.error ? (
          <ErrorState error={q.error} retry={() => q.refetch()} />
        ) : (q.data ?? []).length === 0 ? (
          <EmptyState title="No collections yet" />
        ) : (
          <ListingRows rows={q.data!} base="/collector/listings" />
        )}
      </Card>
    </div>
  );
}
