import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Pencil, RefreshCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResinChip } from '../components/domain';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Notice,
  PageHeader,
  SampleTag,
  Select,
  StatusPill,
  Table,
  Tabs,
  Td,
  Textarea,
  Th,
  useToast,
} from '../components/ui';
import { api } from '../lib/api';
import { ACTION_LABEL, ago, dateTime, kg, ROLE_LABEL } from '../lib/format';
import { PLASTIC_TYPES, type AuditEvent, type BatchSummary, type EmissionFactor, type ListingSummary, type User } from '../lib/types';
import { BatchRows } from './Collector';
import { ListingRows } from './Generator';

export function AdminOperations() {
  const q = useQuery({ queryKey: ['admin', 'ops'], queryFn: () => api.get<{ listings: ListingSummary[]; batches: BatchSummary[] }>('/admin/operations'), refetchInterval: 20_000 });
  const [tab, setTab] = useState<'listings' | 'batches'>('listings');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const toast = useToast();
  const qc = useQueryClient();
  const reset = useMutation({
    mutationFn: () => api.post<{ listings: number; batches: number }>('/admin/demo/reset'),
    onSuccess: (r) => {
      toast('success', `Demo data restored: ${r.listings} listings, ${r.batches} batches`);
      qc.invalidateQueries();
    },
    onError: (e) => toast('error', (e as Error).message),
  });
  const [confirmReset, setConfirmReset] = useState(false);
  const s = search.trim().toLowerCase();
  const listings = (q.data?.listings ?? []).filter(
    (l) => (!status || l.status === status) && (!type || l.plasticType === type) && (!s || l.code.toLowerCase().includes(s) || l.generator?.orgName.toLowerCase().includes(s) || l.collector?.orgName.toLowerCase().includes(s)),
  );
  const batches = (q.data?.batches ?? []).filter(
    (b) => (!status || b.status === status) && (!type || b.plasticType === type) && (!s || b.code.toLowerCase().includes(s) || b.collector?.orgName.toLowerCase().includes(s) || b.recycler?.orgName.toLowerCase().includes(s)),
  );
  const statuses = tab === 'listings' ? ['LISTED', 'REQUESTED', 'ACCEPTED', 'SCHEDULED', 'COLLECTED', 'IN_TRANSIT', 'RECEIVED', 'RECYCLED', 'REJECTED', 'CANCELLED'] : ['OPEN', 'DISPATCHED', 'RECEIVED', 'RECYCLED', 'REJECTED'];
  return (
    <div className="fade-in space-y-5">
      <PageHeader
        eyebrow="Operations"
        title="All activity"
        subtitle="Every listing and batch across the network."
        actions={
          <Button variant="secondary" icon={<RefreshCcw className="h-4 w-4" />} onClick={() => setConfirmReset(true)}>
            Reset demo data
          </Button>
        }
      />
      <Card>
        <div className="px-5 pt-2">
          <Tabs
            value={tab}
            onChange={(v) => {
              setTab(v);
              setStatus('');
            }}
            items={[
              { value: 'listings', label: 'Listings', count: q.data?.listings.length },
              { value: 'batches', label: 'Batches', count: q.data?.batches.length },
            ]}
          />
        </div>
        <div className="flex flex-wrap gap-2 px-5 py-3 border-b border-line">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-2.5 top-2 text-muted" aria-hidden />
            <Input placeholder="Code or organisation" value={search} onChange={(e) => setSearch(e.target.value)} className="!h-8 pl-8 w-56" aria-label="Search" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="!h-8 w-40" aria-label="Status">
            <option value="">All statuses</option>
            {statuses.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
          <Select value={type} onChange={(e) => setType(e.target.value)} className="!h-8 w-28" aria-label="Plastic type">
            <option value="">All types</option>
            {PLASTIC_TYPES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </div>
        {q.isLoading ? (
          <LoadingBlock rows={8} />
        ) : q.error ? (
          <ErrorState error={q.error} retry={() => q.refetch()} />
        ) : tab === 'listings' ? (
          listings.length ? <ListingRows rows={listings} base="/admin/listings" /> : <EmptyState title="No listings match" />
        ) : batches.length ? (
          <BatchRows rows={batches} base="/admin/batches" />
        ) : (
          <EmptyState title="No batches match" />
        )}
      </Card>
      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset demo data?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={reset.isPending}
              onClick={async () => {
                await reset.mutateAsync().catch(() => undefined);
                setConfirmReset(false);
              }}
            >
              Reset
            </Button>
          </>
        }
      >
        <p className="text-sm">This deletes all records in this database and reloads the fictional Plant X dataset. Use it between demo runs. Everyone is signed out.</p>
      </Dialog>
    </div>
  );
}

interface Exceptions {
  listings: ListingSummary[];
  batches: BatchSummary[];
  unmatched: { id: string; code: string; plasticType: string; areaName: string; estimatedKg: number; reasons: string[] }[];
  humanOverrides: { id: string; aiType: string | null; aiConfidence: number | null; confirmedType: string | null; confirmedBy: string; status: string; createdAt: string; isSample: boolean }[];
}
export function AdminExceptions() {
  const q = useQuery({ queryKey: ['admin', 'exceptions'], queryFn: () => api.get<Exceptions>('/admin/exceptions'), refetchInterval: 30_000 });
  return (
    <div className="fade-in space-y-5">
      <PageHeader eyebrow="Controls" title="Exceptions" subtitle="Weight discrepancies, type mismatches, rejections, stalled material and supply nobody can collect." />
      {q.isLoading ? (
        <LoadingBlock rows={8} />
      ) : q.error || !q.data ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : (
        <>
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-danger" /> Batches with issues ({q.data.batches.length})</span>} />
            {q.data.batches.length ? <BatchRows rows={q.data.batches} base="/admin/batches" /> : <EmptyState icon={<CheckCircle2 className="h-5 w-5" />} title="No batch exceptions" />}
          </Card>
          <Card>
            <CardHeader title={`Listings with issues (${q.data.listings.length})`} />
            {q.data.listings.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Listing</Th>
                    <Th>Type</Th>
                    <Th>Generator</Th>
                    <Th>Collector</Th>
                    <Th>Issue</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.listings.map((l) => (
                    <tr key={l.id}>
                      <Td mono>
                        <Link to={`/admin/listings/${l.id}`} className="hover:text-accent">
                          {l.code}
                        </Link>
                      </Td>
                      <Td>
                        <ResinChip type={l.plasticType} size="sm" />
                      </Td>
                      <Td className="text-[13px]">{l.generator?.orgName}</Td>
                      <Td className="text-[13px]">{l.collector?.orgName ?? '—'}</Td>
                      <Td className="text-[13px] text-danger">{l.exceptions.join(' · ')}</Td>
                      <Td>
                        <StatusPill status={l.status} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="No listing exceptions" />
            )}
          </Card>
          <Card>
            <CardHeader title={`Unmatched supply (${q.data.unmatched.length})`} subtitle="Open listings no active partner can take. Use this to recruit partners." />
            {q.data.unmatched.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Listing</Th>
                    <Th>Type</Th>
                    <Th>Area</Th>
                    <Th right>Kg</Th>
                    <Th>Why no match</Th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.unmatched.map((u) => (
                    <tr key={u.id}>
                      <Td mono>
                        <Link to={`/admin/listings/${u.id}`} className="hover:text-accent">
                          {u.code}
                        </Link>
                      </Td>
                      <Td>
                        <ResinChip type={u.plasticType} size="sm" />
                      </Td>
                      <Td className="text-[13px]">{u.areaName}</Td>
                      <Td right mono>
                        {kg(u.estimatedKg)}
                      </Td>
                      <Td className="text-[13px] text-muted">{u.reasons.join(' · ')}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="Every open listing has at least one eligible collector" />
            )}
          </Card>
          <Card>
            <CardHeader title={`Human overrides of AI (${q.data.humanOverrides.length})`} subtitle="Cases where a person chose a different type than the model, or the model was unavailable." />
            {q.data.humanOverrides.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>When</Th>
                    <Th>AI said</Th>
                    <Th>Person chose</Th>
                    <Th>How</Th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.humanOverrides.map((o) => (
                    <tr key={o.id}>
                      <Td className="text-[13px] text-muted">
                        {ago(o.createdAt)} {o.isSample && <SampleTag />}
                      </Td>
                      <Td className="num text-[13px]">
                        {o.aiType ?? 'unavailable'} {o.aiConfidence !== null && `· ${Math.round(o.aiConfidence * 100)}%`}
                      </Td>
                      <Td>{o.confirmedType && <ResinChip type={o.confirmedType} size="sm" />}</Td>
                      <Td>
                        <Badge tone="amber">{o.confirmedBy.toLowerCase().replace('_', ' ')}</Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="No overrides yet" />
            )}
          </Card>
        </>
      )}
    </div>
  );
}

export function AdminPartners() {
  const toast = useToast();
  const qc = useQueryClient();
  const [role, setRole] = useState<'COLLECTOR' | 'RECYCLER' | 'GENERATOR'>('COLLECTOR');
  const q = useQuery({ queryKey: ['admin', 'users'], queryFn: () => api.get<User[]>('/admin/users') });
  const set = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/admin/users/${id}/status`, { status }),
    onSuccess: () => {
      toast('success', 'Status updated and recorded in the audit log');
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (e) => toast('error', (e as Error).message),
  });
  const rows = (q.data ?? []).filter((u) => u.role === role);
  const pending = (q.data ?? []).filter((u) => u.status === 'PENDING').length;
  return (
    <div className="fade-in space-y-5">
      <PageHeader eyebrow="Network" title="Partners and users" subtitle="Verify new collectors and recyclers before they receive matches. Suspended accounts are signed out immediately." />
      {pending > 0 && <Notice tone="amber" title={`${pending} account${pending > 1 ? 's' : ''} awaiting verification`} />}
      <Card>
        <div className="px-5 pt-2">
          <Tabs
            value={role}
            onChange={setRole}
            items={(['COLLECTOR', 'RECYCLER', 'GENERATOR'] as const).map((r) => ({ value: r, label: ROLE_LABEL[r] + 's', count: (q.data ?? []).filter((u) => u.role === r).length }))}
          />
        </div>
        {q.isLoading ? (
          <LoadingBlock rows={6} />
        ) : q.error ? (
          <ErrorState error={q.error} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Organisation</Th>
                <Th>Area</Th>
                {role !== 'GENERATOR' && <Th>Handles</Th>}
                {role !== 'GENERATOR' && <Th right>Radius / capacity</Th>}
                <Th>Status</Th>
                <Th right>Action</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <Td>
                    <div className="font-medium">{u.orgName}</div>
                    <div className="text-[12px] text-muted">
                      {u.orgType} · {u.email}
                    </div>
                  </Td>
                  <Td className="text-[13px]">{u.address.split(',').pop()?.trim()}</Td>
                  {role !== 'GENERATOR' && (
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {u.profile?.acceptedTypes.map((t) => (
                          <ResinChip key={t} type={t} size="sm" />
                        ))}
                      </div>
                      {u.profile && !u.profile.isAvailable && <Badge tone="amber" className="mt-1">unavailable</Badge>}
                    </Td>
                  )}
                  {role !== 'GENERATOR' && (
                    <Td right mono className="text-[13px] whitespace-nowrap">
                      {u.profile?.serviceRadiusKm} km · {kg(u.profile?.capacityKg)}
                      {u.profile?.minLotKg ? <div className="text-muted">min lot {kg(u.profile.minLotKg)}</div> : null}
                    </Td>
                  )}
                  <Td>
                    <StatusPill status={u.status} />
                  </Td>
                  <Td right>
                    <div className="flex justify-end gap-1.5">
                      {u.status !== 'ACTIVE' && (
                        <Button size="sm" loading={set.isPending && set.variables?.id === u.id} onClick={() => set.mutate({ id: u.id, status: 'ACTIVE' })}>
                          {u.status === 'PENDING' ? 'Verify' : 'Reinstate'}
                        </Button>
                      )}
                      {u.status !== 'SUSPENDED' && (
                        <Button size="sm" variant="danger" onClick={() => set.mutate({ id: u.id, status: 'SUSPENDED' })}>
                          Suspend
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

export function AdminFactors() {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'factors'], queryFn: () => api.get<EmissionFactor[]>('/admin/emission-factors') });
  const [edit, setEdit] = useState<EmissionFactor | null>(null);
  const [value, setValue] = useState('');
  const [basis, setBasis] = useState('');
  const [source, setSource] = useState('');
  const [url, setUrl] = useState('');
  const save = useMutation({
    mutationFn: () => api.put(`/admin/emission-factors/${edit!.plasticType}`, { kgCo2ePerKg: value === '' ? null : Number(value), basis, source, sourceUrl: url || undefined }),
    onSuccess: () => {
      toast('success', 'Factor saved. The dashboard recalculates immediately; the change is in the audit log.');
      setEdit(null);
      qc.invalidateQueries();
    },
    onError: (e) => toast('error', (e as Error).message),
  });
  return (
    <div className="fade-in space-y-5">
      <PageHeader
        eyebrow="Methodology"
        title="CO₂ emission factors"
        subtitle="Avoided emissions per kilogram recycled, by plastic type. A type without a sourced factor is excluded from the estimate rather than guessed."
      />
      <Card>
        {q.isLoading ? (
          <LoadingBlock />
        ) : q.error ? (
          <ErrorState error={q.error} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Type</Th>
                <Th right>kg CO₂e / kg</Th>
                <Th>Basis</Th>
                <Th>Source</Th>
                <Th>Updated</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {(q.data ?? []).map((f) => (
                <tr key={f.plasticType}>
                  <Td>
                    <ResinChip type={f.plasticType} size="sm" />
                  </Td>
                  <Td right mono>
                    {f.kgCo2ePerKg ?? <Badge>excluded</Badge>}
                  </Td>
                  <Td className="text-[12px] text-ink2 max-w-sm">{f.basis}</Td>
                  <Td className="text-[12px] max-w-xs">
                    {f.sourceUrl ? (
                      <a className="text-accent hover:underline" href={f.sourceUrl} target="_blank" rel="noreferrer">
                        {f.source}
                      </a>
                    ) : (
                      f.source
                    )}
                  </Td>
                  <Td className="text-[12px] text-muted whitespace-nowrap">
                    {dateTime(f.updatedAt)}
                    <div>{f.updatedBy}</div>
                  </Td>
                  <Td right>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setEdit(f);
                        setValue(f.kgCo2ePerKg === null ? '' : String(f.kgCo2ePerKg));
                        setBasis(f.basis);
                        setSource(f.source);
                        setUrl(f.sourceUrl ?? '');
                      }}
                    >
                      Edit
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Notice title="Why only some types have factors">
        US EPA WARM v15 publishes net recycling emission factors for PET and HDPE; it lists LDPE, PP, PS and PVC recycling as not available. We report those kilograms as recycled but do not assign them CO₂ savings until a sourced factor is entered here.
      </Notice>
      <Dialog
        open={!!edit}
        onClose={() => setEdit(null)}
        title={`Edit ${edit?.plasticType} factor`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button loading={save.isPending} disabled={basis.length < 3 || source.length < 3} onClick={() => save.mutate()}>
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="kg CO₂e avoided per kg" htmlFor="fv" hint="Leave empty to exclude this type">
            <Input id="fv" type="number" step="0.01" min={0} value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <Field label="Basis / calculation" htmlFor="fb">
            <Textarea id="fb" value={basis} onChange={(e) => setBasis(e.target.value)} />
          </Field>
          <Field label="Source" htmlFor="fs">
            <Input id="fs" value={source} onChange={(e) => setSource(e.target.value)} />
          </Field>
          <Field label="Source URL" htmlFor="fu" hint="Optional">
            <Input id="fu" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}

export function AdminAudit() {
  const [action, setAction] = useState('');
  const q = useQuery({ queryKey: ['admin', 'events', action], queryFn: () => api.get<AuditEvent[]>(`/admin/events?limit=300${action ? `&action=${encodeURIComponent(action)}` : ''}`) });
  const actions = useMemo(() => Object.keys(ACTION_LABEL), []);
  return (
    <div className="fade-in space-y-5">
      <PageHeader eyebrow="Audit" title="Audit log" subtitle="Append-only record of every status change, verification, account and methodology change." />
      <Card>
        <div className="px-5 py-3 border-b border-line">
          <Select value={action} onChange={(e) => setAction(e.target.value)} className="!h-8 w-72" aria-label="Filter by action">
            <option value="">All actions (latest 300)</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {ACTION_LABEL[a]}
              </option>
            ))}
          </Select>
        </div>
        {q.isLoading ? (
          <LoadingBlock rows={8} />
        ) : q.error ? (
          <ErrorState error={q.error} />
        ) : (q.data ?? []).length === 0 ? (
          <EmptyState title="No events" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Action</Th>
                <Th>Actor</Th>
                <Th>Change</Th>
                <Th>Detail</Th>
              </tr>
            </thead>
            <tbody>
              {q.data!.map((e) => (
                <tr key={e.id}>
                  <Td className="text-[12px] text-muted whitespace-nowrap num">{dateTime(e.at)}</Td>
                  <Td className="text-[13px]">
                    {e.listingId && e.entityType === 'listing' ? (
                      <Link to={`/admin/listings/${e.listingId}`} className="hover:text-accent">
                        {ACTION_LABEL[e.action] ?? e.action}
                      </Link>
                    ) : e.batchId && e.entityType === 'batch' ? (
                      <Link to={`/admin/batches/${e.batchId}`} className="hover:text-accent">
                        {ACTION_LABEL[e.action] ?? e.action}
                      </Link>
                    ) : (
                      ACTION_LABEL[e.action] ?? e.action
                    )}
                  </Td>
                  <Td className="text-[13px]">
                    {e.actorName}
                    <div className="text-[11px] text-muted lowercase">{e.actorRole}</div>
                  </Td>
                  <Td className="text-[12px] num whitespace-nowrap">{e.fromStatus || e.toStatus ? `${e.fromStatus ?? '·'} → ${e.toStatus ?? '·'}` : '—'}</Td>
                  <Td className="text-[12px] text-ink2 max-w-md">{e.note}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
