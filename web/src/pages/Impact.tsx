import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Leaf, Recycle, RotateCcw, Scale, Timer, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ResinChip } from '../components/domain';
import { Badge, Button, Card, CardHeader, cx, EmptyState, ErrorState, LoadingBlock, Notice, PageHeader, Select, StatTile, Table, Td, Th } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { isoDay, kg, monthLabel, num, pct, RESIN, tonnes } from '../lib/format';
import { PLASTIC_TYPES, type Area, type ImpactReport } from '../lib/types';
import { useTokens } from '../lib/useTokens';

const TITLES = {
  ADMIN: { eyebrow: 'Plant X network', title: 'Impact dashboard', sub: 'Kilograms diverted by plastic type and area, from collection to recycler-verified output, with a disclosed CO₂ estimate.' },
  GENERATOR: { eyebrow: 'My impact', title: 'What your plastic became', sub: 'Only kilograms a recycler verified are counted as recycled.' },
  COLLECTOR: { eyebrow: 'Performance', title: 'Collection performance', sub: 'Your pickups, accuracy of weights, and how much of what you collected was recycled.' },
  RECYCLER: { eyebrow: 'Processing', title: 'Processing analytics', sub: 'Intake, yield and outcomes for material delivered to you.' },
};

const PRESETS = [
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: 'All time', days: 0 },
];

export default function ImpactPage() {
  const { user } = useAuth();
  const role = user!.role;
  const tk = useTokens();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [type, setType] = useState('');
  const [area, setArea] = useState('');
  const [includeSample, setIncludeSample] = useState(true);
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (type) params.set('plasticType', type);
  if (area) params.set('areaId', area);
  if (!includeSample) params.set('includeSample', 'false');
  const qs = params.toString();
  const q = useQuery({ queryKey: ['impact', qs], queryFn: () => api.get<ImpactReport>(`/impact${qs ? `?${qs}` : ''}`), refetchInterval: 20_000 });
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api.get<Area[]>('/areas') });
  const r = q.data;
  const t = TITLES[role];
  const monthly = useMemo(() => (r?.monthly ?? []).map((m) => ({ ...m, label: monthLabel(m.month) })), [r]);
  const typeData = useMemo(() => (r?.byType ?? []).map((x) => ({ ...x, fill: RESIN[x.plasticType].color })), [r]);
  const filtered = !!(from || to || type || area || !includeSample);

  return (
    <div className="fade-in space-y-5">
      <PageHeader eyebrow={t.eyebrow} title={t.title} subtitle={t.sub} />

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex gap-1" role="group" aria-label="Date presets">
            {PRESETS.map((p) => (
              <Button
                key={p.label}
                size="sm"
                variant="secondary"
                onClick={() => {
                  setFrom(p.days ? isoDay(new Date(Date.now() - p.days * 86400000)) : '');
                  setTo('');
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>
          <label className="text-[12px] text-muted">
            From
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="block h-8 px-2 rounded border border-line bg-surface text-ink text-sm" />
          </label>
          <label className="text-[12px] text-muted">
            To
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="block h-8 px-2 rounded border border-line bg-surface text-ink text-sm" />
          </label>
          <label className="text-[12px] text-muted">
            Plastic
            <Select value={type} onChange={(e) => setType(e.target.value)} className="!h-8 !text-sm w-28">
              <option value="">All</option>
              {PLASTIC_TYPES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </label>
          <label className="text-[12px] text-muted">
            Area
            <Select value={area} onChange={(e) => setArea(e.target.value)} className="!h-8 !text-sm w-40">
              <option value="">All areas</option>
              {(areas.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex items-center gap-2 text-[13px] h-8">
            <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent))]" checked={includeSample} onChange={(e) => setIncludeSample(e.target.checked)} />
            Include sample data
          </label>
          {filtered && (
            <Button
              size="sm"
              variant="ghost"
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => {
                setFrom('');
                setTo('');
                setType('');
                setArea('');
                setIncludeSample(true);
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </Card>

      {q.isLoading ? (
        <LoadingBlock rows={10} />
      ) : q.error || !r ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : (
        <>
          {includeSample && (
            <p className="text-[12px] text-muted -mt-2">
              Includes fictional sample records for Plant X. Untick “Include sample data” to see only records created in this session.
            </p>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            <StatTile tone="accent" label="Verified recycled" value={tonnes(r.totals.verifiedKg)} sub="Accepted by recyclers" icon={<CheckCircle2 className="h-4 w-4" />} />
            <StatTile label="CO₂e avoided" value={tonnes(r.co2.totalKg)} sub={r.co2.excludedKg ? `${kg(r.co2.excludedKg)} excluded (no factor)` : 'All types have factors'} icon={<Leaf className="h-4 w-4" />} />
            <StatTile label="Collected" value={tonnes(r.totals.collectedKg)} sub={`${num(r.totals.pickups)} pickups`} icon={<Truck className="h-4 w-4" />} />
            <StatTile label="Pending" value={tonnes(r.totals.pendingKg)} sub="Collected, not yet recycled" icon={<Timer className="h-4 w-4" />} />
            <StatTile label="Conversion" value={pct(r.totals.conversionPct)} sub="Verified ÷ collected" icon={<Scale className="h-4 w-4" />} />
            <StatTile label="Recycled output" value={tonnes(r.totals.recycledOutputKg)} sub={`${r.totals.batchesRecycled} batches · ${kg(r.totals.rejectedKg)} rejected`} icon={<Recycle className="h-4 w-4" />} />
          </div>

          <div className="grid xl:grid-cols-[1.6fr_1fr] gap-5">
            <Card>
              <CardHeader title="Monthly trend" subtitle="Collected weight vs recycler-verified weight" />
              <div className="p-4 h-[300px]">
                {monthly.length === 0 ? (
                  <EmptyState title="No data in this range" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke={tk.line} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: tk.muted, fontSize: 12 }} axisLine={{ stroke: tk.line }} tickLine={false} />
                      <YAxis tick={{ fill: tk.muted, fontSize: 12 }} axisLine={false} tickLine={false} width={48} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}t` : `${v}`)} />
                      <Tooltip contentStyle={{ background: tk.surface, border: `1px solid ${tk.line}`, borderRadius: 6, color: tk.ink }} formatter={(v: number, n) => [kg(v), n]} cursor={{ fill: tk.sunken }} />
                      <Legend wrapperStyle={{ fontSize: 12, color: tk.muted }} />
                      <Bar dataKey="collectedKg" name="Collected" fill={tk.ink2} radius={[3, 3, 0, 0]} maxBarSize={36} />
                      <Line dataKey="verifiedKg" name="Verified recycled" stroke={tk.accent} strokeWidth={2.5} dot={{ r: 3, fill: tk.accent }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="From listing to recycled" subtitle="Where kilograms drop out" />
              <div className="p-5 space-y-3">
                {r.funnel.map((f, i) => {
                  const max = Math.max(...r.funnel.map((x) => x.kg), 1);
                  return (
                    <div key={f.stage}>
                      <div className="flex justify-between text-[13px]">
                        <span>{f.stage}</span>
                        <span className="num">{kg(f.kg)}</span>
                      </div>
                      <div className="h-3 mt-1 rounded bg-sunken overflow-hidden">
                        <div className={cx('h-full rounded', i === 3 ? 'bg-accent' : i === 2 ? 'bg-accent/70' : 'bg-ink/60')} style={{ width: `${(f.kg / max) * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
                <p className="text-[12px] text-muted pt-1">Listed weight is the generator's estimate; later stages are weighed.</p>
              </div>
            </Card>
          </div>

          <div className="grid xl:grid-cols-2 gap-5">
            <Card>
              <CardHeader title="By plastic type" subtitle="Collected vs verified, by recycler-verified type" />
              <div className="p-4 h-[280px]">
                {typeData.length === 0 ? (
                  <EmptyState title="No data" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={typeData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke={tk.line} vertical={false} />
                      <XAxis dataKey="plasticType" tick={{ fill: tk.ink2, fontSize: 12, fontFamily: 'IBM Plex Mono' }} axisLine={{ stroke: tk.line }} tickLine={false} />
                      <YAxis tick={{ fill: tk.muted, fontSize: 12 }} axisLine={false} tickLine={false} width={48} />
                      <Tooltip contentStyle={{ background: tk.surface, border: `1px solid ${tk.line}`, borderRadius: 6, color: tk.ink }} formatter={(v: number, n) => [kg(v), n]} cursor={{ fill: tk.sunken }} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="collectedKg" name="Collected" fill={tk.line} stroke={tk.muted} radius={[3, 3, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="verifiedKg" name="Verified recycled" fill={tk.accent} radius={[3, 3, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="By area" subtitle="Where verified material came from" />
              <div className="p-5 space-y-2.5 max-h-[300px] overflow-y-auto">
                {r.byArea.length === 0 && <p className="text-sm text-muted">No data.</p>}
                {r.byArea.map((a) => {
                  const max = Math.max(...r.byArea.map((x) => Math.max(x.collectedKg, x.verifiedKg)), 1);
                  return (
                    <div key={a.areaId} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-[13px]">
                      <span className="truncate">{a.areaName}</span>
                      <div className="relative h-4 rounded bg-sunken overflow-hidden">
                        <div className="absolute inset-y-0 left-0 bg-ink/15" style={{ width: `${(a.collectedKg / max) * 100}%` }} />
                        <div className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${(a.verifiedKg / max) * 100}%` }} />
                      </div>
                      <span className="num w-20 text-right">{kg(a.verifiedKg)}</span>
                    </div>
                  );
                })}
                <p className="text-[11px] text-muted pt-1">
                  <span className="inline-block h-2 w-3 bg-accent rounded-sm mr-1 align-middle" /> verified{' '}
                  <span className="inline-block h-2 w-3 bg-ink/15 rounded-sm ml-2 mr-1 align-middle" /> collected
                </p>
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader title="CO₂e avoided: calculation" subtitle={r.co2.formula} />
            <Table>
              <thead>
                <tr>
                  <Th>Type</Th>
                  <Th right>Verified kg</Th>
                  <Th right>Factor (kg CO₂e/kg)</Th>
                  <Th right>CO₂e avoided</Th>
                  <Th>Basis</Th>
                </tr>
              </thead>
              <tbody>
                {r.co2.byType.map((c) => {
                  const f = r.factors.find((x) => x.plasticType === c.plasticType);
                  return (
                    <tr key={c.plasticType}>
                      <Td>
                        <ResinChip type={c.plasticType} size="sm" />
                      </Td>
                      <Td right mono>
                        {kg(c.verifiedKg)}
                      </Td>
                      <Td right mono>
                        {c.factor ?? <Badge>no factor</Badge>}
                      </Td>
                      <Td right mono className={c.included ? '' : 'text-muted'}>
                        {c.included ? kg(c.co2eKg) : 'excluded'}
                      </Td>
                      <Td className="text-[12px] text-muted max-w-md">{f?.basis}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <div className="p-5 border-t border-line text-[12px] text-muted space-y-1">
              <p>{r.co2.note}</p>
              {r.factors[0] && (
                <p>
                  Source:{' '}
                  {r.factors[0].sourceUrl ? (
                    <a href={r.factors[0].sourceUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                      {r.factors[0].source}
                    </a>
                  ) : (
                    r.factors[0].source
                  )}
                  . Factors are editable by the platform admin and every change is audited.
                </p>
              )}
            </div>
          </Card>

          {r.collectors.length > 0 && role !== 'GENERATOR' && role !== 'RECYCLER' && (
            <Card>
              <CardHeader title="Collector performance" />
              <Table>
                <thead>
                  <tr>
                    <Th>Collector</Th>
                    <Th right>Pickups</Th>
                    <Th right>Collected</Th>
                    <Th right>Declined</Th>
                    <Th right>Avg weight variance</Th>
                    <Th right>Avg request → pickup</Th>
                    <Th right>Completion</Th>
                  </tr>
                </thead>
                <tbody>
                  {r.collectors.map((c) => (
                    <tr key={c.id}>
                      <Td className="font-medium">{c.name}</Td>
                      <Td right mono>{c.pickups}</Td>
                      <Td right mono>{kg(c.collectedKg)}</Td>
                      <Td right mono>{c.declined}</Td>
                      <Td right mono className={c.avgVariancePct !== null && c.avgVariancePct > 10 ? 'text-amber' : ''}>{c.avgVariancePct !== null ? `${c.avgVariancePct}%` : '—'}</Td>
                      <Td right mono>{c.avgHoursToCollect !== null ? `${c.avgHoursToCollect} h` : '—'}</Td>
                      <Td right mono>{c.reliabilityPct}%</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}

          {r.recyclers.length > 0 && role !== 'GENERATOR' && role !== 'COLLECTOR' && (
            <Card>
              <CardHeader title="Recycler performance" />
              <Table>
                <thead>
                  <tr>
                    <Th>Recycler</Th>
                    <Th right>Batches</Th>
                    <Th right>Received</Th>
                    <Th right>Accepted</Th>
                    <Th right>Output</Th>
                    <Th right>Yield</Th>
                    <Th right>Rejected</Th>
                    <Th right>Type mismatches</Th>
                    <Th right>Dispatch → recycled</Th>
                  </tr>
                </thead>
                <tbody>
                  {r.recyclers.map((c) => (
                    <tr key={c.id}>
                      <Td className="font-medium">{c.name}</Td>
                      <Td right mono>{c.batches}</Td>
                      <Td right mono>{kg(c.receivedKg)}</Td>
                      <Td right mono>{kg(c.acceptedKg)}</Td>
                      <Td right mono>{kg(c.outputKg)}</Td>
                      <Td right mono>{pct(c.yieldPct)}</Td>
                      <Td right mono className={c.rejected ? 'text-danger' : ''}>{c.rejected}</Td>
                      <Td right mono className={c.mismatches ? 'text-amber' : ''}>{c.mismatches}</Td>
                      <Td right mono>{c.avgDaysToRecycle !== null ? `${c.avgDaysToRecycle} d` : '—'}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}

          {role === 'ADMIN' && (
            <Notice title="How to read these numbers">
              Collected = collector's weighed pickups. Verified = weight a recycler accepted into processing for batches confirmed recycled. Pending = collected material whose batch is not yet recycled or rejected. CO₂e is an estimate using published factors; it is not a measurement.
            </Notice>
          )}
        </>
      )}
    </div>
  );
}
