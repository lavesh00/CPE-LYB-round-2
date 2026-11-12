import { useMutation, useQuery } from '@tanstack/react-query';
import { FormEvent, useEffect, useState } from 'react';
import { ResinChip } from '../components/domain';
import { Badge, Button, Card, CardHeader, cx, Field, Input, KV, PageHeader, Select, StatusPill, useToast } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { DAYS, ROLE_LABEL } from '../lib/format';
import { PLASTIC_TYPES, type Area, type PlasticType } from '../lib/types';

export function ProfilePage() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api.get<Area[]>('/areas') });
  const [f, setF] = useState({ displayName: '', orgName: '', address: '', areaId: '', phone: '' });
  const [types, setTypes] = useState<PlasticType[]>([]);
  const [days, setDays] = useState<number[]>([]);
  const [radius, setRadius] = useState(0);
  const [capacity, setCapacity] = useState(0);
  const [minLot, setMinLot] = useState(0);
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    if (!user) return;
    setF({ displayName: user.displayName, orgName: user.orgName, address: user.address, areaId: user.areaId, phone: user.phone ?? '' });
    if (user.profile) {
      setTypes(user.profile.acceptedTypes);
      setDays(user.profile.workingDays);
      setRadius(user.profile.serviceRadiusKm);
      setCapacity(user.profile.capacityKg);
      setMinLot(user.profile.minLotKg);
      setAvailable(user.profile.isAvailable);
    }
  }, [user]);

  const save = useMutation({
    mutationFn: () =>
      api.patch('/profile', {
        ...f,
        phone: f.phone || undefined,
        profile: user?.profile ? { acceptedTypes: types, workingDays: days, serviceRadiusKm: radius, capacityKg: capacity, minLotKg: minLot, isAvailable: available } : undefined,
      }),
    onSuccess: async () => {
      await refresh();
      toast('success', 'Profile saved. Matching uses the new details immediately.');
    },
    onError: (e) => toast('error', (e as Error).message),
  });
  if (!user) return null;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (user.profile && (types.length === 0 || days.length === 0)) return toast('error', 'Choose at least one plastic type and one working day');
    save.mutate();
  };

  return (
    <div className="fade-in max-w-3xl">
      <PageHeader eyebrow={ROLE_LABEL[user.role]} title="Profile" subtitle="These details drive matching and appear to your partners." />
      <form onSubmit={submit} className="space-y-5">
        <Card>
          <CardHeader title="Organisation" action={<StatusPill status={user.status} />} />
          <div className="p-5 grid sm:grid-cols-2 gap-4">
            <KV label="Email">{user.email}</KV>
            <KV label="Type">{user.orgType}</KV>
            <Field label="Organisation name" htmlFor="o">
              <Input id="o" value={f.orgName} onChange={set('orgName')} />
            </Field>
            <Field label="Contact person" htmlFor="p">
              <Input id="p" value={f.displayName} onChange={set('displayName')} />
            </Field>
            <Field label="Area" htmlFor="a">
              <Select id="a" value={f.areaId} onChange={set('areaId')}>
                {(areas.data ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Address" htmlFor="ad">
              <Input id="ad" value={f.address} onChange={set('address')} />
            </Field>
            <Field label="Phone" htmlFor="ph" hint="Optional">
              <Input id="ph" value={f.phone} onChange={set('phone')} />
            </Field>
            {user.isSample && (
              <div className="self-end">
                <Badge>Fictional demonstration account</Badge>
              </div>
            )}
          </div>
        </Card>
        {user.profile && (
          <Card>
            <CardHeader title="Matching profile" subtitle="Used by the matching engine to decide which listings and batches you are offered." />
            <div className="p-5 space-y-4">
              <label className="flex items-center gap-2.5 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent))]" checked={available} onChange={(e) => setAvailable(e.target.checked)} />
                Available for new work
              </label>
              <div className="flex flex-wrap gap-2">
                {PLASTIC_TYPES.map((t) => (
                  <button
                    type="button"
                    key={t}
                    aria-pressed={types.includes(t)}
                    onClick={() => setTypes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}
                    className={cx('rounded', types.includes(t) ? 'ring-2 ring-accent' : 'opacity-50 hover:opacity-100')}
                  >
                    <ResinChip type={t} size="sm" />
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <Field label="Service radius (km)" htmlFor="r">
                  <Input id="r" type="number" value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
                </Field>
                <Field label="Capacity (kg)" htmlFor="c">
                  <Input id="c" type="number" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
                </Field>
                {user.role === 'RECYCLER' && (
                  <Field label="Minimum lot (kg)" htmlFor="m">
                    <Input id="m" type="number" value={minLot} onChange={(e) => setMinLot(Number(e.target.value))} />
                  </Field>
                )}
              </div>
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
            </div>
          </Card>
        )}
        <Button type="submit" loading={save.isPending}>
          Save changes
        </Button>
      </form>
    </div>
  );
}
