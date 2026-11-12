import type { ListingStatus, PlasticType, Role } from './types';

export const RESIN: Record<PlasticType | 'UNKNOWN', { code: string; color: string; name: string }> = {
  PET: { code: '1', color: '#2F6FB0', name: 'Polyethylene terephthalate' },
  HDPE: { code: '2', color: '#24877A', name: 'High-density polyethylene' },
  PVC: { code: '3', color: '#B4533A', name: 'Polyvinyl chloride' },
  LDPE: { code: '4', color: '#B8841C', name: 'Low-density polyethylene' },
  PP: { code: '5', color: '#7258B0', name: 'Polypropylene' },
  PS: { code: '6', color: '#5A6876', name: 'Polystyrene' },
  OTHER: { code: '7', color: '#8A6E4B', name: 'Other / multi-layer' },
  UNKNOWN: { code: '?', color: '#8C9590', name: 'Not identified' },
};

const kgFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
export const kg = (n: number | null | undefined, unit = true) =>
  n === null || n === undefined ? '—' : `${kgFmt.format(n)}${unit ? ' kg' : ''}`;
export const num = (n: number | null | undefined, dp = 0) =>
  n === null || n === undefined ? '—' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: dp }).format(n);
export const tonnes = (kgVal: number) => (kgVal >= 1000 ? `${kgFmt.format(kgVal / 1000)} t` : `${kgFmt.format(kgVal)} kg`);
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${Math.round(n)}%`);

export const dateTime = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
export const date = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const shortDate = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—';
export function ago(s: string | null | undefined) {
  if (!s) return '—';
  const diff = (Date.now() - new Date(s).getTime()) / 1000;
  if (Math.abs(diff) < 60) return 'just now';
  const fut = diff < 0;
  const a = Math.abs(diff);
  const v = a < 3600 ? `${Math.round(a / 60)} min` : a < 86400 ? `${Math.round(a / 3600)} h` : `${Math.round(a / 86400)} d`;
  return fut ? `in ${v}` : `${v} ago`;
}
export const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

export const STATUS_LABEL: Record<string, string> = {
  LISTED: 'Listed',
  REQUESTED: 'Requested',
  ACCEPTED: 'Accepted',
  SCHEDULED: 'Scheduled',
  COLLECTED: 'Collected',
  IN_TRANSIT: 'In transit',
  RECEIVED: 'At recycler',
  RECYCLED: 'Recycled',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  OPEN: 'Open',
  DISPATCHED: 'Dispatched',
  ACTIVE: 'Active',
  PENDING: 'Pending verification',
  SUSPENDED: 'Suspended',
};

export type Tone = 'neutral' | 'accent' | 'amber' | 'danger' | 'info';
export const STATUS_TONE: Record<string, Tone> = {
  LISTED: 'neutral',
  REQUESTED: 'amber',
  ACCEPTED: 'info',
  SCHEDULED: 'info',
  COLLECTED: 'info',
  IN_TRANSIT: 'info',
  RECEIVED: 'info',
  OPEN: 'neutral',
  DISPATCHED: 'info',
  RECYCLED: 'accent',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  ACTIVE: 'accent',
  PENDING: 'amber',
  SUSPENDED: 'danger',
};

export const CUSTODY: { status: ListingStatus; label: string }[] = [
  { status: 'LISTED', label: 'Listed' },
  { status: 'REQUESTED', label: 'Requested' },
  { status: 'ACCEPTED', label: 'Accepted' },
  { status: 'SCHEDULED', label: 'Scheduled' },
  { status: 'COLLECTED', label: 'Collected' },
  { status: 'IN_TRANSIT', label: 'In transit' },
  { status: 'RECEIVED', label: 'Received' },
  { status: 'RECYCLED', label: 'Recycled' },
];

export const ROLE_HOME: Record<Role, string> = {
  GENERATOR: '/generator',
  COLLECTOR: '/collector',
  RECYCLER: '/recycler',
  ADMIN: '/admin',
};
export const ROLE_LABEL: Record<Role, string> = {
  GENERATOR: 'Waste generator',
  COLLECTOR: 'Collector',
  RECYCLER: 'Recycler',
  ADMIN: 'Platform admin',
};

export const ACTION_LABEL: Record<string, string> = {
  'listing.created': 'Listed on the exchange',
  'listing.request': 'Pickup requested',
  'listing.claim': 'Claimed by collector',
  'listing.accept': 'Accepted by collector',
  'listing.decline': 'Declined by collector',
  'listing.schedule': 'Pickup scheduled',
  'listing.collect': 'Collected and weighed',
  'listing.cancel': 'Cancelled',
  'listing.batched': 'Added to batch',
  'listing.batch_dispatch': 'Handed over to recycler',
  'listing.batch_receive': 'Received by recycler',
  'listing.batch_reject': 'Rejected by recycler',
  'listing.batch_recycle': 'Recycling confirmed',
  'batch.created': 'Batch created, QR issued',
  'batch.dispatch': 'Batch dispatched',
  'batch.receive': 'Intake verified',
  'batch.reject': 'Batch rejected',
  'batch.recycle': 'Recycling confirmed',
  'user.registered': 'Account registered',
  'user.status': 'Account status changed',
  'factor.updated': 'Emission factor updated',
};

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** yyyy-mm-dd in local time, for <input type=date>. */
export const isoDay = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const isoLocal = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 16);
};
