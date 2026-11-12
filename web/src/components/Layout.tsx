import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  BarChart3,
  Boxes,
  Brain,
  ClipboardList,
  Factory,
  Gift,
  History,
  LayoutDashboard,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  Moon,
  PackageOpen,
  Plus,
  ScrollText,
  Sun,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago, ROLE_LABEL } from '../lib/format';
import type { Notification, Role } from '../lib/types';
import { cx } from './ui';

type NavItem = { to: string; label: string; icon: ReactNode; end?: boolean };
const I = (C: typeof Bell) => <C className="h-[18px] w-[18px]" aria-hidden />;
const NAV: Record<Role, NavItem[]> = {
  GENERATOR: [
    { to: '/generator', label: 'My plastic', icon: I(LayoutDashboard), end: true },
    { to: '/generator/new', label: 'New listing', icon: I(Plus) },
    { to: '/generator/rewards', label: 'Rewards', icon: I(Gift) },
    { to: '/generator/impact', label: 'My impact', icon: I(Leaf) },
  ],
  COLLECTOR: [
    { to: '/collector', label: 'Pickup queue', icon: I(ClipboardList), end: true },
    { to: '/collector/nearby', label: 'Nearby listings', icon: I(MapPin) },
    { to: '/collector/batches', label: 'Batches', icon: I(Boxes) },
    { to: '/collector/history', label: 'History', icon: I(History) },
    { to: '/collector/impact', label: 'Performance', icon: I(BarChart3) },
  ],
  RECYCLER: [
    { to: '/recycler', label: 'Intake', icon: I(Truck), end: true },
    { to: '/recycler/inventory', label: 'Inventory', icon: I(PackageOpen) },
    { to: '/recycler/impact', label: 'Processing', icon: I(BarChart3) },
  ],
  ADMIN: [
    { to: '/admin', label: 'Impact', icon: I(Leaf), end: true },
    { to: '/admin/operations', label: 'Operations', icon: I(Factory) },
    { to: '/admin/exceptions', label: 'Exceptions', icon: I(AlertTriangle) },
    { to: '/admin/partners', label: 'Partners', icon: I(Users) },
    { to: '/admin/ai', label: 'AI quality', icon: I(Brain) },
    { to: '/admin/factors', label: 'CO₂ factors', icon: I(ScrollText) },
    { to: '/admin/audit', label: 'Audit log', icon: I(History) },
  ],
};

export function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const s = localStorage.getItem('cpe.theme');
      if (s === 'light' || s === 'dark') return s;
    } catch {
      /* ignore */
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('cpe.theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))] as const;
}

export function Brand({ light }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 group" aria-label="CPE home">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="7" fill={light ? '#1c3a2e' : '#10231c'} />
        <path d="M16 6 26 24H6Z" fill="none" stroke="#7fd1a3" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="16" cy="18" r="2.6" fill="#7fd1a3" />
      </svg>
      <div className="leading-tight">
        <div className={cx('font-semibold tracking-tight text-[15px]', light ? 'text-white' : 'text-ink')}>CPE</div>
        <div className={cx('text-[11px]', light ? 'text-rail-ink/70' : 'text-muted')}>Circular Plastics Exchange</div>
      </div>
    </Link>
  );
}

function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const nav = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<{ unread: number; items: Notification[] }>('/notifications'),
    refetchInterval: 15_000,
  });
  const readAll = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const unread = q.data?.unread ?? 0;
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative h-9 w-9 grid place-items-center rounded hover:bg-sunken text-ink2"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-danger text-white text-[10px] font-semibold grid place-items-center num">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="fade-in absolute right-0 mt-2 w-[min(360px,calc(100vw-24px))] bg-surface border border-line rounded-lg shadow-lift z-40">
          <div className="flex items-center justify-between px-4 py-3 border-b border-line">
            <span className="font-semibold text-sm">Notifications</span>
            {unread > 0 && (
              <button className="text-[12px] text-accent hover:underline" onClick={() => readAll.mutate()}>
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-[420px] overflow-y-auto divide-y divide-line">
            {(q.data?.items ?? []).length === 0 && <li className="px-4 py-6 text-sm text-muted text-center">Nothing yet.</li>}
            {(q.data?.items ?? []).map((n) => (
              <li key={n.id}>
                <button
                  className={cx('w-full text-left px-4 py-3 hover:bg-sunken/60', !n.readAt && 'bg-accent-soft/30')}
                  onClick={async () => {
                    setOpen(false);
                    if (!n.readAt) {
                      await api.post(`/notifications/${n.id}/read`).catch(() => undefined);
                      qc.invalidateQueries({ queryKey: ['notifications'] });
                    }
                    if (n.link) nav(n.link);
                  }}
                >
                  <div className="flex items-start gap-2">
                    {!n.readAt && <span className="h-2 w-2 rounded-full bg-accent mt-1.5 shrink-0" aria-label="unread" />}
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{n.title}</p>
                      <p className="text-[13px] text-muted">{n.body}</p>
                      <p className="text-[11px] text-muted mt-1">{ago(n.at)}</p>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const [theme, toggle] = useTheme();
  const [drawer, setDrawer] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => setDrawer(false), [loc.pathname]);
  if (!user) return null;
  const items = NAV[user.role];

  const sidebar = (
    <div className="flex flex-col h-full bg-rail text-rail-ink">
      <div className="px-5 py-5 border-b border-white/5">
        <Brand light />
      </div>
      <div className="px-5 pt-5 pb-2 label-caps !text-rail-ink/50">{ROLE_LABEL[user.role]}</div>
      <nav className="flex-1 px-3 space-y-0.5" aria-label="Main">
        {items.map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            end={it.end}
            className={({ isActive }) =>
              cx(
                'flex items-center gap-3 h-10 px-3 rounded text-[14px] transition-colors',
                isActive ? 'bg-white/10 text-white font-medium shadow-[inset_3px_0_0_#7fd1a3]' : 'text-rail-ink/80 hover:bg-white/5 hover:text-white',
              )
            }
          >
            {it.icon}
            {it.label}
          </NavLink>
        ))}
      </nav>
      <div className="p-4 border-t border-white/5 text-[11px] text-rail-ink/50 leading-relaxed">
        Plant X network · fictional demonstration data. AI suggestions are always reviewable.
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden lg:block sticky top-0 h-screen">{sidebar}</aside>
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="w-[264px] max-w-[85vw] h-full shadow-lift">{sidebar}</div>
          <button className="flex-1 bg-black/40" aria-label="Close menu" onClick={() => setDrawer(false)} />
        </div>
      )}
      <div className="min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-bg/90 backdrop-blur border-b border-line">
          <div className="h-14 px-4 sm:px-6 lg:px-8 flex items-center gap-3">
            <button className="lg:hidden h-9 w-9 grid place-items-center rounded hover:bg-sunken" onClick={() => setDrawer(true)} aria-label="Open menu">
              {drawer ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="lg:hidden">
              <Brand />
            </div>
            <div className="hidden lg:block text-[13px] text-muted truncate">
              <span className="text-ink font-medium">{user.orgName}</span>
              {user.status === 'PENDING' && <span className="ml-2 text-amber">· awaiting verification</span>}
            </div>
            <div className="ml-auto flex items-center gap-1">
              <button onClick={toggle} className="h-9 w-9 grid place-items-center rounded hover:bg-sunken text-ink2" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
                {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
              </button>
              <NotificationsBell />
              <Link to="/profile" className="h-9 px-2 flex items-center gap-2 rounded hover:bg-sunken" aria-label="Profile">
                <span className="h-7 w-7 rounded-full bg-ink text-surface grid place-items-center text-[12px] font-semibold">
                  {user.displayName.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:block text-[13px] max-w-[140px] truncate">{user.displayName}</span>
              </Link>
              <button
                onClick={async () => {
                  await logout();
                  nav('/login');
                }}
                className="h-9 w-9 grid place-items-center rounded hover:bg-sunken text-ink2"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        </header>
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1320px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
