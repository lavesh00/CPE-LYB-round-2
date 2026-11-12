import type { BatchStatus, ListingStatus, Role } from '../common/domain';

/**
 * The only place where status changes are defined. A transition that is not
 * in these tables cannot happen, whichever client asks for it.
 */
export interface Transition<S extends string> {
  from: readonly S[];
  to: S;
  role: Role;
  label: string;
}

export const LISTING_TRANSITIONS = {
  request: { from: ['LISTED'], to: 'REQUESTED', role: 'GENERATOR', label: 'Pickup requested' },
  claim: { from: ['LISTED'], to: 'ACCEPTED', role: 'COLLECTOR', label: 'Claimed by collector' },
  accept: { from: ['REQUESTED'], to: 'ACCEPTED', role: 'COLLECTOR', label: 'Request accepted' },
  decline: { from: ['REQUESTED', 'ACCEPTED'], to: 'LISTED', role: 'COLLECTOR', label: 'Declined by collector' },
  schedule: { from: ['ACCEPTED', 'SCHEDULED'], to: 'SCHEDULED', role: 'COLLECTOR', label: 'Pickup scheduled' },
  collect: { from: ['SCHEDULED'], to: 'COLLECTED', role: 'COLLECTOR', label: 'Collected and weighed' },
  cancel: {
    from: ['LISTED', 'REQUESTED', 'ACCEPTED', 'SCHEDULED'],
    to: 'CANCELLED',
    role: 'GENERATOR',
    label: 'Cancelled by generator',
  },
} as const satisfies Record<string, Transition<ListingStatus>>;
export type ListingAction = keyof typeof LISTING_TRANSITIONS;

export const BATCH_TRANSITIONS = {
  dispatch: { from: ['OPEN'], to: 'DISPATCHED', role: 'COLLECTOR', label: 'Handed over for delivery' },
  receive: { from: ['DISPATCHED'], to: 'RECEIVED', role: 'RECYCLER', label: 'Received and verified' },
  reject: { from: ['DISPATCHED'], to: 'REJECTED', role: 'RECYCLER', label: 'Rejected at intake' },
  recycle: { from: ['RECEIVED'], to: 'RECYCLED', role: 'RECYCLER', label: 'Recycling confirmed' },
} as const satisfies Record<string, Transition<BatchStatus>>;
export type BatchAction = keyof typeof BATCH_TRANSITIONS;

/** What a listing becomes when its batch changes status. */
export const LISTING_STATUS_FOR_BATCH: Partial<Record<BatchStatus, ListingStatus>> = {
  DISPATCHED: 'IN_TRANSIT',
  RECEIVED: 'RECEIVED',
  RECYCLED: 'RECYCLED',
  REJECTED: 'REJECTED',
};

export class TransitionError extends Error {
  constructor(
    public readonly kind: 'ROLE' | 'STATE',
    message: string,
  ) {
    super(message);
  }
}

export function checkTransition<S extends string>(
  table: Record<string, Transition<S>>,
  action: string,
  current: S,
  role: Role,
): S {
  const t = table[action];
  if (!t) throw new TransitionError('STATE', `Unknown action "${action}"`);
  if (t.role !== role) {
    throw new TransitionError('ROLE', `Only a ${t.role.toLowerCase()} can do this (${t.label.toLowerCase()})`);
  }
  if (!(t.from as readonly string[]).includes(current)) {
    throw new TransitionError(
      'STATE',
      `Cannot ${action} while status is ${current}. Allowed from: ${t.from.join(', ')}`,
    );
  }
  return t.to;
}

/** Ordered stages shown on the custody strip. */
export const CUSTODY_STAGES: ListingStatus[] = [
  'LISTED',
  'REQUESTED',
  'ACCEPTED',
  'SCHEDULED',
  'COLLECTED',
  'IN_TRANSIT',
  'RECEIVED',
  'RECYCLED',
];
