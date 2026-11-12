import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, CheckCircle2, ChevronRight, CloudOff, Gift, ImageUp, Leaf, Plus, RotateCcw, Scale, ScanSearch } from 'lucide-react';
import { DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CameraCapture, canUseCamera } from '../components/CameraCapture';
import { ConfidenceMeter, CustodyStrip, MatchList, ResinChip, ResinMark } from '../components/domain';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  cx,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Notice,
  PageHeader,
  SampleTag,
  StatTile,
  StatusPill,
  Table,
  Tabs,
  Td,
  Textarea,
  Th,
  useToast,
} from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago, date, isoDay, kg, num, RESIN, shortDate, tonnes } from '../lib/format';
import { PLASTIC_TYPES, type Classification, type ImpactReport, type ListingSummary, type MatchResult, type PlasticType } from '../lib/types';

const ACTIVE = ['LISTED', 'REQUESTED', 'ACCEPTED', 'SCHEDULED', 'COLLECTED', 'IN_TRANSIT', 'RECEIVED'];

interface Rewards {
  balance: number;
  verifiedKg: number;
  entries: { id: string; points: number; verifiedKg: number; description: string; at: string; listingId: string }[];
  rule: string;
}

export function ListingRows({ rows, base }: { rows: ListingSummary[]; base: string }) {
  return (
    <>
      <ul className="md:hidden divide-y divide-line">
        {rows.map((l) => (
          <li key={l.id}>
            <Link to={`${base}/${l.id}`} className="block px-4 py-3.5 hover:bg-sunken/50">
              <div className="flex items-center gap-2">
                <ResinChip type={l.plasticType} size="sm" />
                <span className="num text-[13px] text-muted">{l.code}</span>
                <span className="ml-auto">
                  <StatusPill status={l.status} />
                </span>
              </div>
              <div className="flex items-center justify-between mt-2 text-[13px]">
                <span className="num">{kg(l.actualKg ?? l.estimatedKg)}</span>
                <span className="text-muted">{l.collector?.orgName ?? l.areaName}</span>
              </div>
              <div className="mt-2.5">
                <CustodyStrip status={l.status} compact />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Table className="hidden md:block">
        <thead>
          <tr>
            <Th>Listing</Th>
            <Th>Type</Th>
            <Th right>Weight</Th>
            <Th>Progress</Th>
            <Th>Status</Th>
            <Th>Partner</Th>
            <Th>Updated</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id} className="hover:bg-sunken/40">
              <Td>
                <Link to={`${base}/${l.id}`} className="num font-medium hover:text-accent">
                  {l.code}
                </Link>
                <div className="flex gap-1.5 mt-1">
                  {l.isSample && <SampleTag />}
                  {l.exceptions.length > 0 && <Badge tone="danger">{l.exceptions.length} issue</Badge>}
                </div>
              </Td>
              <Td>
                <ResinChip type={l.plasticType} size="sm" />
              </Td>
              <Td right mono>
                {l.actualKg !== null ? kg(l.actualKg) : <span className="text-muted">~{kg(l.estimatedKg)}</span>}
              </Td>
              <Td className="w-40">
                <CustodyStrip status={l.status} compact />
              </Td>
              <Td>
                <StatusPill status={l.status} />
              </Td>
              <Td className="text-[13px] text-ink2">{l.collector?.orgName ?? <span className="text-muted">—</span>}</Td>
              <Td className="text-[13px] text-muted whitespace-nowrap">{ago(l.updatedAt)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}

export function GeneratorHome() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'active' | 'done' | 'all'>('active');
  const listings = useQuery({ queryKey: ['listings', 'mine'], queryFn: () => api.get<ListingSummary[]>('/listings/mine'), refetchInterval: 15_000 });
  const impact = useQuery({ queryKey: ['impact', 'self'], queryFn: () => api.get<ImpactReport>('/impact') });
  const rewards = useQuery({ queryKey: ['rewards'], queryFn: () => api.get<Rewards>('/rewards/me') });
  const rows = useMemo(() => {
    const all = listings.data ?? [];
    if (tab === 'active') return all.filter((l) => ACTIVE.includes(l.status));
    if (tab === 'done') return all.filter((l) => !ACTIVE.includes(l.status));
    return all;
  }, [listings.data, tab]);
  const activeCount = (listings.data ?? []).filter((l) => ACTIVE.includes(l.status)).length;

  return (
    <div className="fade-in">
      <PageHeader
        eyebrow={user?.orgName}
        title="My plastic"
        subtitle="Photograph what you have, choose a collector, and follow it until a recycler confirms it was recycled."
        actions={
          <Link to="/generator/new">
            <Button icon={<Plus className="h-4 w-4" />}>New listing</Button>
          </Link>
        }
      />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatTile tone="accent" label="Verified recycled" value={impact.data ? tonnes(impact.data.totals.verifiedKg) : '—'} sub="Confirmed by recyclers" icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatTile label="CO₂e avoided" value={impact.data ? `${num(impact.data.co2.totalKg)} kg` : '—'} sub="Estimate, see My impact" icon={<Leaf className="h-4 w-4" />} />
        <StatTile label="Points" value={rewards.data ? num(rewards.data.balance) : '—'} sub="Earned on verified kg only" icon={<Gift className="h-4 w-4" />} />
        <StatTile label="Active listings" value={listings.data ? activeCount : '—'} sub={impact.data ? `${kg(impact.data.totals.awaitingPickupKg)} awaiting pickup` : ' '} icon={<Scale className="h-4 w-4" />} />
      </div>
      <Card>
        <div className="px-4 sm:px-5 pt-2">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'active', label: 'In progress', count: activeCount },
              { value: 'done', label: 'Completed', count: (listings.data?.length ?? 0) - activeCount },
              { value: 'all', label: 'All' },
            ]}
          />
        </div>
        {listings.isLoading ? (
          <LoadingBlock rows={5} />
        ) : listings.error ? (
          <ErrorState error={listings.error} retry={() => listings.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ImageUp className="h-5 w-5" />}
            title={tab === 'active' ? 'Nothing in progress' : 'No listings here yet'}
            body="Take a photo of your sorted plastic. The app suggests the type, you confirm it, and nearby collectors are matched."
            action={
              <Link to="/generator/new">
                <Button icon={<Plus className="h-4 w-4" />}>Create a listing</Button>
              </Link>
            }
          />
        ) : (
          <ListingRows rows={rows} base="/generator/listings" />
        )}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ New listing wizard
const STEPS = ['Photo', 'Review type', 'Details', 'Choose collector'];

function TypePicker({ value, onChange, suggested }: { value: PlasticType | null; onChange: (t: PlasticType) => void; suggested?: string | null }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Plastic type">
      {PLASTIC_TYPES.map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={value === t}
          onClick={() => onChange(t)}
          className={cx(
            'flex items-start gap-2 p-2.5 rounded border text-left transition-colors',
            value === t ? 'border-accent bg-accent-soft/60 ring-2 ring-accent/20' : 'border-line bg-surface hover:border-ink/30',
          )}
        >
          <ResinMark type={t} size={22} />
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold num">
              {t}
              {suggested === t && <span className="ml-1 text-[10px] font-medium text-accent">AI</span>}
            </span>
            <span className="block text-[11px] text-muted leading-tight">{RESIN[t].name}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function NewListing() {
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [cls, setCls] = useState<Classification | null>(null);
  const [type, setType] = useState<PlasticType | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [estimatedKg, setEstimatedKg] = useState('');
  const today = new Date();
  const [from, setFrom] = useState(isoDay(new Date(today.getTime() + 86400000)));
  const [to, setTo] = useState(isoDay(new Date(today.getTime() + 4 * 86400000)));
  const [notes, setNotes] = useState('');
  const [formErr, setFormErr] = useState<Record<string, string>>({});
  const [listingId, setListingId] = useState<string | null>(null);
  const [requesting, setRequesting] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nativeCamRef = useRef<HTMLInputElement>(null);
  const [camOpen, setCamOpen] = useState(false);
  const status = useQuery({ queryKey: ['ai-status'], queryFn: () => api.get<{ configured: boolean; model: string; reviewThreshold: number }>('/classifications/status') });

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  /** Large or unusual photos (e.g. HEIC from an iPhone) are resized to 1600 px JPEG so they upload reliably. */
  const prepare = async (f: File): Promise<File> => {
    // Leave ordinary, reasonably sized files byte-for-byte unchanged.
    if (/^image\/(jpeg|png|webp)$/.test(f.type) && f.size <= 3.5 * 1024 * 1024) return f;
    try {
      const bmp = await createImageBitmap(f);
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.9));
      return blob ? new File([blob], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
    } catch {
      return f;
    }
  };

  const pick = async (picked: File | undefined) => {
    if (!picked) return;
    if (!picked.type.startsWith('image/')) return toast('error', 'Choose an image file (JPEG, PNG or WebP)');
    const f = await prepare(picked);
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return toast('error', 'This photo format is not supported. Try a JPEG or PNG.');
    if (f.size > 8 * 1024 * 1024) return toast('error', 'Photo is larger than 8 MB');
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setCls(null);
  };

  const classify = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('image', file!);
      return api.upload<Classification>('/classifications', fd);
    },
    onSuccess: (c) => {
      setCls(c);
      const ok = c.status === 'OK' && c.plastic_type && c.plastic_type !== 'UNKNOWN';
      setType(ok && !c.review_required ? (c.plastic_type as PlasticType) : null);
      setReviewed(false);
      setStep(1);
    },
    onError: (e) => toast('error', (e as Error).message),
  });

  const create = useMutation({
    mutationFn: () =>
      api.post<{ id: string; code: string }>('/listings', {
        classificationId: cls!.id,
        plasticType: type,
        reviewed: cls!.review_required ? reviewed : undefined,
        estimatedKg: Number(estimatedKg),
        pickupFrom: new Date(`${from}T00:00:00`).toISOString(),
        pickupTo: new Date(`${to}T23:59:00`).toISOString(),
        notes: notes || undefined,
      }),
    onSuccess: (r) => {
      setListingId(r.id);
      qc.invalidateQueries({ queryKey: ['listings'] });
      toast('success', `Listing ${r.code} published`);
      setStep(3);
    },
    onError: (e) => toast('error', (e as Error).message),
  });

  const matches = useQuery({
    queryKey: ['matches', listingId],
    queryFn: () => api.get<{ collectors: MatchResult; recyclers: MatchResult }>(`/listings/${listingId}/matches`),
    enabled: !!listingId,
  });

  const request = async (collectorId: string, name: string) => {
    setRequesting(collectorId);
    try {
      await api.post(`/listings/${listingId}/request`, { collectorId });
      qc.invalidateQueries({ queryKey: ['listings'] });
      toast('success', `Pickup requested from ${name}`);
      nav(`/generator/listings/${listingId}`);
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setRequesting(null);
    }
  };

  const submitDetails = (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    const q = Number(estimatedKg);
    if (!estimatedKg || Number.isNaN(q) || q < 0.5) err.kg = 'Enter at least 0.5 kg';
    else if (q > 5000) err.kg = 'Split quantities above 5,000 kg into several listings';
    if (from < isoDay(new Date())) err.from = 'Cannot start in the past';
    if (to < from) err.to = 'Must be on or after the start date';
    setFormErr(err);
    if (Object.keys(err).length === 0) create.mutate();
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    pick(e.dataTransfer.files?.[0]);
  };

  const aiOk = cls?.status === 'OK';
  const canContinue = !!type && (!cls?.review_required || reviewed);

  return (
    <div className="fade-in max-w-4xl">
      <PageHeader eyebrow="New listing" title="Offer plastic for collection" subtitle="Four steps. Nothing is published until you confirm the plastic type." />
      <ol className="flex items-center gap-2 mb-6 overflow-x-auto" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2 shrink-0">
            <span
              className={cx(
                'h-7 w-7 rounded-full grid place-items-center text-[12px] font-semibold num border-2',
                i < step ? 'bg-ink border-ink text-surface' : i === step ? 'border-accent text-accent' : 'border-line text-muted',
              )}
              aria-current={i === step ? 'step' : undefined}
            >
              {i + 1}
            </span>
            <span className={cx('text-[13px]', i === step ? 'font-semibold' : 'text-muted')}>{s}</span>
            {i < STEPS.length - 1 && <ChevronRight className="h-4 w-4 text-line" aria-hidden />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card>
          <div className="p-5 space-y-4">
            {status.data && !status.data.configured && (
              <Notice tone="amber" title="AI identification is not configured on this server" icon={<CloudOff className="h-4 w-4" />}>
                You can still upload a photo. You will choose the plastic type yourself.
              </Notice>
            )}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={onDrop}
              className={cx(
                'relative rounded-lg border-2 border-dashed transition-colors grid place-items-center text-center min-h-[280px] overflow-hidden',
                drag ? 'border-accent bg-accent-soft/40' : 'border-line bg-sunken/40',
              )}
            >
              {preview ? (
                <img src={preview} alt="Selected plastic" className="max-h-[360px] w-auto object-contain" />
              ) : (
                <div className="p-8">
                  <div className="h-12 w-12 rounded-full bg-surface border border-line grid place-items-center mx-auto text-ink2">
                    <Camera className="h-5 w-5" />
                  </div>
                  <p className="font-medium mt-3">Drop a photo here, upload one, or take one with your camera</p>
                  <p className="text-[13px] text-muted mt-1 max-w-xs mx-auto">One kind of plastic per photo works best. Include a visible resin code if there is one.</p>
                </div>
              )}
            </div>
            {/* Upload: any image from the device. Native camera: phone fallback when live capture is unavailable. */}
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} aria-label="Upload photo" />
            <input ref={nativeCamRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} aria-label="Open phone camera" />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<ImageUp className="h-4 w-4" />} onClick={() => inputRef.current?.click()}>
                {file ? 'Upload another' : 'Upload photo'}
              </Button>
              <Button
                variant="secondary"
                icon={<Camera className="h-4 w-4" />}
                onClick={() => (canUseCamera() ? setCamOpen(true) : nativeCamRef.current?.click())}
              >
                Take photo
              </Button>
              <Button disabled={!file} loading={classify.isPending} icon={<ScanSearch className="h-4 w-4" />} onClick={() => classify.mutate()}>
                {classify.isPending ? 'Identifying plastic…' : 'Identify plastic'}
              </Button>
            </div>
            <CameraCapture open={camOpen} onClose={() => setCamOpen(false)} onCapture={(f) => pick(f)} />
            <p className="text-[12px] text-muted">
              The photo is re-encoded on our server (location metadata removed) and only the image is sent to the AI model. Do not photograph people or documents.
            </p>
          </div>
        </Card>
      )}

      {step === 1 && cls && (
        <div className="grid lg:grid-cols-[280px_1fr] gap-4">
          <Card className="overflow-hidden">
            {preview && <img src={preview} alt="Your photo" className="w-full max-h-[320px] object-cover" />}
            <div className="p-4 text-[12px] text-muted space-y-1">
              {aiOk ? (
                <>
                  <p>
                    Model: <span className="num text-ink2">{cls.model ?? '—'}</span>
                  </p>
                  {cls.latency_ms !== null && <p>Answered in {(cls.latency_ms / 1000).toFixed(1)} s</p>}
                  {cls.cached && <Badge tone="info">Cached answer for this exact photo</Badge>}
                </>
              ) : (
                <p>No AI answer for this photo ({cls.error_code?.toLowerCase().replace('_', ' ') ?? 'unavailable'}).</p>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="AI identification" subtitle="A suggestion to check, not a decision." />
            <div className="p-5 space-y-5">
              {!aiOk ? (
                <Notice tone="amber" title="AI classification is unavailable" icon={<CloudOff className="h-4 w-4" />}>
                  {cls.status === 'INVALID' ? 'The model returned an answer that failed our checks, so it was discarded.' : cls.classification_reason}
                  <p>Choose the plastic type below, or ask the AI again in a few seconds.</p>
                  <div className="mt-2">
                    <Button size="sm" variant="secondary" loading={classify.isPending} icon={<ScanSearch className="h-3.5 w-3.5" />} onClick={() => classify.mutate()}>
                      Try AI again
                    </Button>
                  </div>
                </Notice>
              ) : (
                <div className="grid sm:grid-cols-2 gap-5">
                  <div>
                    <p className="label-caps mb-2">Suggested type</p>
                    <ResinChip type={cls.plastic_type ?? 'UNKNOWN'} size="lg" />
                    <p className="text-[12px] text-muted mt-2">{cls.plastic_type ? RESIN[cls.plastic_type]?.name : ''}</p>
                  </div>
                  <ConfidenceMeter value={cls.confidence} band={cls.confidence_band} threshold={status.data?.reviewThreshold ?? 0.8} />
                </div>
              )}
              {aiOk && (
                <div className="grid sm:grid-cols-2 gap-5">
                  <div>
                    <p className="label-caps mb-1.5">What the model saw</p>
                    <ul className="text-[13px] space-y-1 list-disc pl-4 text-ink2">
                      {cls.visual_observations.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="label-caps mb-1.5">Reasoning</p>
                    <p className="text-[13px] text-ink2">{cls.classification_reason}</p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {cls.mixed_materials && <Badge tone="amber">Mixed materials</Badge>}
                      {cls.contamination_visible && <Badge tone="amber">Contamination visible</Badge>}
                    </div>
                  </div>
                </div>
              )}
              {cls.review_required && aiOk && (
                <Notice tone="amber" title="Your review is required">
                  <ul className="list-disc pl-4">
                    {cls.review_reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </Notice>
              )}
              <div>
                <p className="text-[13px] font-medium mb-2">
                  {cls.review_required ? 'Choose the plastic type' : 'Plastic type (change it if the suggestion is wrong)'}
                </p>
                <TypePicker value={type} onChange={setType} suggested={aiOk ? cls.plastic_type : null} />
                {aiOk && type && cls.plastic_type !== type && <p className="text-[12px] text-amber mt-2">You are overriding the AI suggestion. This is recorded.</p>}
              </div>
              {cls.review_required && (
                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[rgb(var(--accent))]" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
                  <span>I have checked the material and confirm it is {type ?? 'the selected type'}.</span>
                </label>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={() => setStep(0)}>
                  Use another photo
                </Button>
                <Button disabled={!canContinue} onClick={() => setStep(2)}>
                  Continue
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {step === 2 && (
        <Card>
          <CardHeader title="Quantity and pickup window" subtitle={`Pickup from ${user?.address ?? 'your registered address'}`} action={type && <ResinChip type={type} />} />
          <form onSubmit={submitDetails} className="p-5 space-y-4" noValidate>
            <div className="grid sm:grid-cols-3 gap-4">
              <Field label="Estimated weight (kg)" htmlFor="kg" error={formErr.kg} hint="The collector weighs it at pickup" required>
                <Input id="kg" type="number" inputMode="decimal" min={0.5} step={0.5} value={estimatedKg} onChange={(e) => setEstimatedKg(e.target.value)} invalid={!!formErr.kg} />
              </Field>
              <Field label="Available from" htmlFor="from" error={formErr.from} required>
                <Input id="from" type="date" min={isoDay(new Date())} value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label="Available until" htmlFor="to" error={formErr.to} required>
                <Input id="to" type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} />
              </Field>
            </div>
            <Field label="Notes for the collector" htmlFor="notes" hint="Optional, e.g. gate number or bag count">
              <Textarea id="notes" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button type="submit" loading={create.isPending}>
                Publish listing
              </Button>
            </div>
          </form>
        </Card>
      )}

      {step === 3 && listingId && (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Matched collectors"
              subtitle="Ranked by distance, free capacity, completion record and working days. Partners that cannot take this listing are shown with the reason."
            />
            {matches.isLoading ? (
              <LoadingBlock rows={4} />
            ) : matches.error ? (
              <ErrorState error={matches.error} retry={() => matches.refetch()} />
            ) : (
              <MatchList
                result={matches.data!.collectors}
                actionLabel="Request pickup"
                busyId={requesting}
                onPick={(c) => request(c.partnerId, c.orgName)}
                emptyText="No collector can take this listing right now. It stays open and visible to Plant X, and will be matched when a partner becomes available."
              />
            )}
            <div className="px-5 py-3 border-t border-line flex justify-end">
              <Button variant="ghost" onClick={() => nav(`/generator/listings/${listingId}`)}>
                Decide later
              </Button>
            </div>
          </Card>
          {matches.data && (
            <Card>
              <CardHeader title="Likely recycler destination" subtitle="For information. Your collector chooses the recycler when the batch is ready." />
              <MatchList result={matches.data.recyclers} emptyText="No recycler in range accepts this plastic type yet." />
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Rewards
export function GeneratorRewards() {
  const r = useQuery({ queryKey: ['rewards'], queryFn: () => api.get<Rewards>('/rewards/me') });
  return (
    <div className="fade-in">
      <PageHeader eyebrow="Rewards" title="Points for verified recycling" subtitle="Points are issued only after a recycler has verified and recycled your material, so they reflect real outcomes." />
      {r.isLoading ? (
        <LoadingBlock />
      ) : r.error ? (
        <ErrorState error={r.error} retry={() => r.refetch()} />
      ) : (
        <>
          <div className="grid sm:grid-cols-3 gap-3 mb-6">
            <StatTile tone="accent" label="Points balance" value={num(r.data!.balance)} icon={<Gift className="h-4 w-4" />} />
            <StatTile label="Verified kilograms" value={kg(r.data!.verifiedKg)} sub="Accepted into recycling" />
            <StatTile label="Rewarded listings" value={r.data!.entries.filter((e) => e.points > 0).length} sub={`${r.data!.entries.filter((e) => e.points === 0).length} not rewarded`} />
          </div>
          <Notice title="How points work">{r.data!.rule}</Notice>
          <Card className="mt-4">
            <CardHeader title="Points ledger" />
            {r.data!.entries.length === 0 ? (
              <EmptyState icon={<Gift className="h-5 w-5" />} title="No points yet" body="Your first points arrive when a recycler confirms one of your listings was recycled." />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Detail</Th>
                    <Th right>Verified</Th>
                    <Th right>Points</Th>
                  </tr>
                </thead>
                <tbody>
                  {r.data!.entries.map((e) => (
                    <tr key={e.id}>
                      <Td className="whitespace-nowrap text-[13px] text-muted">{shortDate(e.at)}</Td>
                      <Td className="text-[13px]">
                        <Link to={`/generator/listings/${e.listingId}`} className="hover:text-accent">
                          {e.description}
                        </Link>
                      </Td>
                      <Td right mono>
                        {kg(e.verifiedKg)}
                      </Td>
                      <Td right mono className={e.points === 0 ? 'text-danger' : 'text-accent-strong font-medium'}>
                        {e.points > 0 ? `+${e.points}` : '0'}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
          <p className="text-[12px] text-muted mt-3">Ledger as of {date(new Date().toISOString())}.</p>
        </>
      )}
    </div>
  );
}
