import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Factory, Home, Truck } from 'lucide-react';
import { FormEvent, ReactNode, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Brand } from '../components/Layout';
import { ResinChip } from '../components/domain';
import { Button, cx, Field, Input, Notice, Select } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { DAYS, ROLE_HOME } from '../lib/format';
import { PLASTIC_TYPES, type Area, type PlasticType, type Role } from '../lib/types';

const DEMO = [
  { role: 'Generator', email: 'meadows@cpe.test', org: 'Green Meadows CHS' },
  { role: 'Collector', email: 'ecoloop@cpe.test', org: 'EcoLoop Collections' },
  { role: 'Recycler', email: 'plantx@cpe.test', org: 'Plant X Circular Polymers' },
  { role: 'Admin', email: 'admin@cpe.test', org: 'Plant X Circularity Office' },
];

function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="hidden lg:flex flex-col justify-between bg-rail text-rail-ink p-12 relative overflow-hidden">
        <Brand light />
        <div className="relative z-10 max-w-md">
          <p className="label-caps !text-[#7fd1a3]">Plant X · circular plastics programme</p>
          <h1 className="text-[40px] leading-[1.08] font-semibold text-white mt-4 tracking-tight">
            Every kilogram,
            <br />
            verified from bin to bale.
          </h1>
          <p className="mt-5 text-[15px] text-rail-ink/80 leading-relaxed">
            Generators photograph their plastic, collectors pool it into traceable batches, and recyclers confirm what actually
            arrived. Impact counts only what a recycler verified.
          </p>
          <ol className="mt-10 grid grid-cols-3 gap-3 text-[13px]">
            {[
              ['Identify', 'Photo → plastic type, with a confidence the person reviews'],
              ['Match', 'Explainable scoring by type, quantity and distance'],
              ['Verify', 'QR custody from pickup to recycled output'],
            ].map(([t, d], i) => (
              <li key={t} className="border-t border-white/15 pt-3">
                <span className="num text-[#7fd1a3]">0{i + 1}</span>
                <p className="font-semibold text-white mt-1">{t}</p>
                <p className="text-rail-ink/70 mt-1 leading-snug">{d}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="flex flex-wrap gap-2 relative z-10 opacity-90">
          {PLASTIC_TYPES.map((t) => (
            <ResinChip key={t} type={t} size="sm" />
          ))}
        </div>
        <svg className="absolute -right-24 -bottom-24 opacity-[0.07]" width="520" height="520" viewBox="0 0 24 24" aria-hidden>
          <path d="M12 2.5 22 20.5H2Z" fill="none" stroke="#fff" strokeWidth="1.2" />
        </svg>
      </aside>
      <main className="flex flex-col px-5 py-8 sm:px-10 lg:px-16 bg-bg">
        <div className="lg:hidden mb-8">
          <Brand />
        </div>
        <div className="w-full max-w-[440px] mx-auto my-auto">{children}</div>
      </main>
    </div>
  );
}

export function LoginPage() {
  const { login, user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [params] = useSearchParams();
  const preset = DEMO.find((d) => d.role.toLowerCase().startsWith(params.get('as') ?? '#'));
  const [email, setEmail] = useState(preset?.email ?? '');
  const [password, setPassword] = useState(preset ? 'Demo@1234' : '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const u = await login(email, password);
      const from = loc.state?.from;
      nav(from && from.startsWith(ROLE_HOME[u.role]) ? from : ROLE_HOME[u.role], { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame>
      <h2 className="text-[26px] font-semibold tracking-tight">Sign in</h2>
      <p className="text-muted mt-1 text-sm">One account per organisation. Your role decides what you see.</p>
      <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!email || !password}>
          Sign in
        </Button>
      </form>
      <p className="text-sm text-muted mt-5">
        New to the exchange?{' '}
        <Link to="/register" className="text-accent font-medium hover:underline">
          Register your organisation
        </Link>
      </p>

      <div className="mt-10 rounded-lg border border-dashed border-line p-4">
        <p className="label-caps">Demo accounts · fictional data</p>
        <p className="text-[12px] text-muted mt-1">
          Password for all: <span className="num text-ink">Demo@1234</span>. Click to fill.
        </p>
        <ul className="mt-3 divide-y divide-line">
          {DEMO.map((d) => (
            <li key={d.email}>
              <button
                type="button"
                className="w-full flex items-center gap-3 py-2 text-left hover:bg-sunken/60 rounded px-1"
                onClick={() => {
                  setEmail(d.email);
                  setPassword('Demo@1234');
                }}
              >
                <span className="w-20 text-[12px] font-semibold text-ink2">{d.role}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] truncate">{d.org}</span>
                  <span className="block text-[12px] text-muted num truncate">{d.email}</span>
                </span>
                <ArrowRight className="h-4 w-4 text-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </AuthFrame>
  );
}

const ROLE_CARDS: { role: Exclude<Role, 'ADMIN'>; title: string; body: string; icon: ReactNode }[] = [
  { role: 'GENERATOR', title: 'Waste generator', body: 'Housing society, campus, office, shop or individual with plastic to hand over.', icon: <Home className="h-5 w-5" /> },
  { role: 'COLLECTOR', title: 'Collector', body: 'Agency or independent collector who picks up and pools material.', icon: <Truck className="h-5 w-5" /> },
  { role: 'RECYCLER', title: 'Recycler', body: 'Facility that verifies intake and turns plastic into recycled material.', icon: <Factory className="h-5 w-5" /> },
];

export function RegisterPage() {
  const { register, user } = useAuth();
  const nav = useNavigate();
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api.get<Area[]>('/areas') });
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => api.get<{ orgTypes: Record<string, string[]> }>('/meta') });
  const [role, setRole] = useState<Exclude<Role, 'ADMIN'> | null>(null);
  const [f, setF] = useState({ email: '', password: '', displayName: '', orgName: '', orgType: '', areaId: '', address: '', phone: '' });
  const [types, setTypes] = useState<PlasticType[]>(['PET', 'HDPE']);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [radius, setRadius] = useState(12);
  const [capacity, setCapacity] = useState(400);
  const [minLot, setMinLot] = useState(100);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const validate = () => {
    const e: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address';
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'At least 8 characters with a letter and a number';
    if (f.displayName.trim().length < 2) e.displayName = 'Enter the contact person’s name';
    if (f.orgName.trim().length < 2) e.orgName = 'Enter the organisation name';
    if (!f.orgType) e.orgType = 'Choose a type';
    if (!f.areaId) e.areaId = 'Choose your area';
    if (f.address.trim().length < 3) e.address = 'Enter an address';
    if (role !== 'GENERATOR' && types.length === 0) e.types = 'Choose at least one plastic type';
    if (role !== 'GENERATOR' && days.length === 0) e.days = 'Choose at least one working day';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!role || !validate()) return;
    setBusy(true);
    setError(null);
    try {
      const u = await register({
        ...f,
        phone: f.phone || undefined,
        role,
        profile: role === 'GENERATOR' ? undefined : { acceptedTypes: types, serviceRadiusKm: radius, capacityKg: capacity, minLotKg: role === 'RECYCLER' ? minLot : 0, workingDays: days },
      });
      nav(ROLE_HOME[u.role], { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame>
      <h2 className="text-[26px] font-semibold tracking-tight">Register your organisation</h2>
      <p className="text-muted mt-1 text-sm">Collectors and recyclers are verified by Plant X before they receive matches.</p>
      <div className="mt-6 grid gap-2" role="radiogroup" aria-label="Role">
        {ROLE_CARDS.map((c) => (
          <button
            key={c.role}
            type="button"
            role="radio"
            aria-checked={role === c.role}
            onClick={() => {
              setRole(c.role);
              setF((x) => ({ ...x, orgType: '' }));
            }}
            className={cx(
              'flex items-start gap-3 text-left p-3.5 rounded-lg border transition-colors',
              role === c.role ? 'border-accent bg-accent-soft/50 ring-2 ring-accent/20' : 'border-line bg-surface hover:border-ink/30',
            )}
          >
            <span className={cx('h-9 w-9 rounded grid place-items-center shrink-0', role === c.role ? 'bg-accent text-white' : 'bg-sunken text-ink2')}>{c.icon}</span>
            <span>
              <span className="block font-semibold text-sm">{c.title}</span>
              <span className="block text-[13px] text-muted">{c.body}</span>
            </span>
          </button>
        ))}
      </div>

      {role && (
        <form onSubmit={submit} className="mt-6 space-y-4 fade-in" noValidate>
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Organisation name" htmlFor="org" error={errors.orgName} required>
              <Input id="org" value={f.orgName} onChange={set('orgName')} invalid={!!errors.orgName} />
            </Field>
            <Field label="Organisation type" htmlFor="otype" error={errors.orgType} required>
              <Select id="otype" value={f.orgType} onChange={set('orgType')}>
                <option value="">Choose…</option>
                {(meta.data?.orgTypes[role] ?? []).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </Field>
            <Field label="Contact person" htmlFor="person" error={errors.displayName} required>
              <Input id="person" value={f.displayName} onChange={set('displayName')} autoComplete="name" invalid={!!errors.displayName} />
            </Field>
            <Field label="Phone" htmlFor="phone" hint="Optional">
              <Input id="phone" value={f.phone} onChange={set('phone')} autoComplete="tel" />
            </Field>
            <Field label="Area" htmlFor="area" error={errors.areaId} required>
              <Select id="area" value={f.areaId} onChange={set('areaId')}>
                <option value="">Choose…</option>
                {(areas.data ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Address" htmlFor="addr" error={errors.address} required>
              <Input id="addr" value={f.address} onChange={set('address')} autoComplete="street-address" invalid={!!errors.address} />
            </Field>
          </div>

          {role !== 'GENERATOR' && (
            <fieldset className="rounded-lg border border-line p-4 space-y-4">
              <legend className="label-caps px-1">What you handle</legend>
              <div>
                <p className="text-[13px] font-medium text-ink2 mb-2">Plastic types accepted</p>
                <div className="flex flex-wrap gap-2">
                  {PLASTIC_TYPES.map((t) => (
                    <button
                      type="button"
                      key={t}
                      aria-pressed={types.includes(t)}
                      onClick={() => setTypes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}
                      className={cx('rounded', types.includes(t) ? 'ring-2 ring-accent' : 'opacity-60 hover:opacity-100')}
                    >
                      <ResinChip type={t} size="sm" />
                    </button>
                  ))}
                </div>
                {errors.types && <p className="text-[12px] text-danger mt-1">{errors.types}</p>}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <Field label="Service radius (km)" htmlFor="rad">
                  <Input id="rad" type="number" min={1} max={200} value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
                </Field>
                <Field label={role === 'COLLECTOR' ? 'Open pickup capacity (kg)' : 'Intake capacity (kg)'} htmlFor="cap">
                  <Input id="cap" type="number" min={10} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
                </Field>
                {role === 'RECYCLER' && (
                  <Field label="Minimum lot (kg)" htmlFor="lot">
                    <Input id="lot" type="number" min={0} value={minLot} onChange={(e) => setMinLot(Number(e.target.value))} />
                  </Field>
                )}
              </div>
              <div>
                <p className="text-[13px] font-medium text-ink2 mb-2">Working days</p>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((d, i) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={days.includes(i)}
                      onClick={() => setDays((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i].sort()))}
                      className={cx('h-8 w-12 rounded text-[13px] border', days.includes(i) ? 'bg-ink text-surface border-ink' : 'bg-surface border-line text-muted')}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                {errors.days && <p className="text-[12px] text-danger mt-1">{errors.days}</p>}
              </div>
            </fieldset>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Email" htmlFor="remail" error={errors.email} required>
              <Input id="remail" type="email" value={f.email} onChange={set('email')} autoComplete="email" invalid={!!errors.email} />
            </Field>
            <Field label="Password" htmlFor="rpw" error={errors.password} hint="8+ characters, a letter and a number" required>
              <Input id="rpw" type="password" value={f.password} onChange={set('password')} autoComplete="new-password" invalid={!!errors.password} />
            </Field>
          </div>
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Create account
          </Button>
        </form>
      )}
      <p className="text-sm text-muted mt-5">
        Already registered?{' '}
        <Link to="/login" className="text-accent font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
