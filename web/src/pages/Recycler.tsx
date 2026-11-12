import { useQuery } from '@tanstack/react-query';
import { Inbox, PackageOpen, QrCode, Recycle, ScanLine, ScanQrCode } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ResinChip } from '../components/domain';
import { StageBar } from '../components/RecyclingPanel';
import { QrScanner } from '../components/QrScanner';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, LoadingBlock, PageHeader, SampleTag, StatTile, Table, Td, Th } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago, kg, pct } from '../lib/format';
import { PLASTIC_TYPES, type BatchSummary } from '../lib/types';
import { BatchRows } from './Collector';

function BatchCards({ rows, empty }: { rows: BatchSummary[]; empty: string }) {
  if (rows.length === 0) return <p className="px-5 py-5 text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((b) => (
        <li key={b.id}>
          <Link to={`/recycler/batches/${b.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 hover:bg-sunken/50">
            <ResinChip type={b.plasticType} />
            <div className="flex-1 min-w-[180px]">
              <div className="num font-medium">{b.code}</div>
              <div className="text-[12px] text-muted">
                from {b.collector?.orgName} · {b.listingCount} pickup{b.listingCount === 1 ? '' : 's'}
              </div>
              <div className="mt-1.5">
                <StageBar status={b.status} />
              </div>
            </div>
            <div className="num text-[18px]">{kg(b.status === 'RECEIVED' ? b.acceptedKg : b.totalKg)}</div>
            <div className="text-[12px] text-muted w-28">{b.status === 'RECEIVED' ? `received ${ago(b.receivedAt)}` : `sent ${ago(b.dispatchedAt)}`}</div>
            {b.isSample && <SampleTag />}
            <Badge tone={b.status === 'RECEIVED' ? 'info' : 'amber'}>{b.status === 'RECEIVED' ? 'Confirm recycling' : 'Verify intake'}</Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RecyclerIntake() {
  const { user } = useAuth();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['batches'], queryFn: () => api.get<BatchSummary[]>('/batches'), refetchInterval: 15_000 });
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = q.data ?? [];
  const incoming = rows.filter((b) => b.status === 'DISPATCHED');
  const processing = rows.filter((b) => b.status === 'RECEIVED');
  const done = rows.filter((b) => ['RECYCLED', 'REJECTED'].includes(b.status));

  const [scanning, setScanning] = useState(false);

  /** Accepts a QR link, a raw token or a printed batch code and opens that batch. */
  const openCode = async (raw: string) => {
    setErr(null);
    const v = raw.trim();
    const token = v.includes('/trace/') ? v.split('/trace/')[1].split(/[?#]/)[0] : v;
    if (!token) return;
    setBusy(true);
    try {
      const r = await api.get<{ id: string }>(`/batches/lookup/${encodeURIComponent(token)}`);
      nav(`/recycler/batches/${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const lookup = (e: FormEvent) => {
    e.preventDefault();
    void openCode(code);
  };

  return (
    <div className="fade-in space-y-5">
      <PageHeader eyebrow={user?.orgName} title="Intake" subtitle="Verify what actually arrived. Your verification is the ground truth for impact, rewards and AI accuracy." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Arriving" value={incoming.length} sub={kg(incoming.reduce((s, b) => s + b.totalKg, 0))} icon={<Inbox className="h-4 w-4" />} />
        <StatTile label="In processing" value={processing.length} sub={kg(processing.reduce((s, b) => s + (b.acceptedKg ?? 0), 0))} icon={<PackageOpen className="h-4 w-4" />} />
        <StatTile tone="accent" label="Recycled output" value={kg(done.reduce((s, b) => s + (b.outputKg ?? 0), 0))} sub={`${done.filter((b) => b.status === 'RECYCLED').length} batches`} icon={<Recycle className="h-4 w-4" />} />
        <StatTile label="Rejected" value={done.filter((b) => b.status === 'REJECTED').length} sub="batches" />
      </div>
      <Card>
        <CardHeader title="Scan or enter a batch label" subtitle="Scan the QR label with your camera, or paste the QR link, the token, or the batch code printed on it." />
        <form onSubmit={lookup} className="p-5 flex flex-col sm:flex-row gap-3 items-start sm:items-end">
          <div className="flex-1 w-full">
            <Field label="Batch code or QR link" htmlFor="code" error={err}>
              <Input id="code" placeholder="PX-PET-0012-AB or https://…/trace/…" value={code} onChange={(e) => setCode(e.target.value)} />
            </Field>
          </div>
          <Button type="submit" loading={busy} icon={<ScanLine className="h-4 w-4" />}>
            Open batch
          </Button>
          <Button type="button" variant="secondary" icon={<ScanQrCode className="h-4 w-4" />} onClick={() => setScanning(true)}>
            Scan QR label
          </Button>
        </form>
        <QrScanner
          open={scanning}
          onClose={() => setScanning(false)}
          onScan={(t) => {
            setCode(t);
            void openCode(t);
          }}
        />
      </Card>
      {q.isLoading ? (
        <LoadingBlock rows={6} />
      ) : q.error ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : (
        <>
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><QrCode className="h-4 w-4 text-amber" /> Arriving batches</span>} subtitle="Dispatched to you, awaiting intake verification." />
            <BatchCards rows={incoming} empty="No batches on their way." />
          </Card>
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><PackageOpen className="h-4 w-4 text-info" /> In processing</span>} subtitle="Accepted at intake. Confirm the recycled output when done." />
            <BatchCards rows={processing} empty="Nothing in processing." />
          </Card>
          <Card>
            <CardHeader title="Closed batches" />
            {done.length === 0 ? <EmptyState title="No closed batches yet" /> : <BatchRows rows={done} base="/recycler/batches" />}
          </Card>
        </>
      )}
    </div>
  );
}

export function RecyclerInventory() {
  const q = useQuery({ queryKey: ['batches'], queryFn: () => api.get<BatchSummary[]>('/batches') });
  const rows = q.data ?? [];
  const byType = PLASTIC_TYPES.map((t) => {
    const of = rows.filter((b) => (b.verifiedType ?? b.plasticType) === t);
    const incoming = of.filter((b) => b.status === 'DISPATCHED').reduce((s, b) => s + b.totalKg, 0);
    const stock = of.filter((b) => b.status === 'RECEIVED').reduce((s, b) => s + (b.acceptedKg ?? 0), 0);
    const recycled = of.filter((b) => b.status === 'RECYCLED');
    const accepted = recycled.reduce((s, b) => s + (b.acceptedKg ?? 0), 0);
    const output = recycled.reduce((s, b) => s + (b.outputKg ?? 0), 0);
    const grades = recycled.reduce<Record<string, number>>((m, b) => ((m[b.qualityGrade ?? '?'] = (m[b.qualityGrade ?? '?'] ?? 0) + 1), m), {});
    return { t, incoming, stock, output, yieldPct: accepted ? (output / accepted) * 100 : null, batches: of.length, grades };
  }).filter((r) => r.batches > 0);

  return (
    <div className="fade-in">
      <PageHeader eyebrow="Inventory" title="Material by type" subtitle="Arriving, in stock awaiting processing, and processed output, by recycler-verified plastic type." />
      <Card>
        {q.isLoading ? (
          <LoadingBlock rows={5} />
        ) : q.error ? (
          <ErrorState error={q.error} />
        ) : byType.length === 0 ? (
          <EmptyState icon={<PackageOpen className="h-5 w-5" />} title="No material yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Type</Th>
                <Th right>Arriving</Th>
                <Th right>In stock</Th>
                <Th right>Recycled output</Th>
                <Th right>Yield</Th>
                <Th>Grades (recycled batches)</Th>
                <Th right>Batches</Th>
              </tr>
            </thead>
            <tbody>
              {byType.map((r) => (
                <tr key={r.t}>
                  <Td>
                    <ResinChip type={r.t} size="sm" />
                  </Td>
                  <Td right mono>
                    {kg(r.incoming)}
                  </Td>
                  <Td right mono>
                    {kg(r.stock)}
                  </Td>
                  <Td right mono>
                    {kg(r.output)}
                  </Td>
                  <Td right mono>
                    {pct(r.yieldPct)}
                  </Td>
                  <Td className="text-[13px] num">
                    {Object.entries(r.grades)
                      .sort()
                      .map(([g, n]) => `${g}×${n}`)
                      .join('  ') || '—'}
                  </Td>
                  <Td right mono>
                    {r.batches}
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
