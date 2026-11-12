import { BATCH_TRANSITIONS, checkTransition, LISTING_TRANSITIONS, TransitionError } from './lifecycle';
import { LISTING_STATUSES, ROLES } from '../common/domain';

describe('lifecycle transitions', () => {
  it('walks the happy path from listed to collected', () => {
    let s = checkTransition(LISTING_TRANSITIONS, 'request', 'LISTED', 'GENERATOR');
    expect(s).toBe('REQUESTED');
    s = checkTransition(LISTING_TRANSITIONS, 'accept', s, 'COLLECTOR');
    s = checkTransition(LISTING_TRANSITIONS, 'schedule', s, 'COLLECTOR');
    s = checkTransition(LISTING_TRANSITIONS, 'collect', s, 'COLLECTOR');
    expect(s).toBe('COLLECTED');
  });

  it('walks a batch from open to recycled', () => {
    let s = checkTransition(BATCH_TRANSITIONS, 'dispatch', 'OPEN', 'COLLECTOR');
    s = checkTransition(BATCH_TRANSITIONS, 'receive', s, 'RECYCLER');
    s = checkTransition(BATCH_TRANSITIONS, 'recycle', s, 'RECYCLER');
    expect(s).toBe('RECYCLED');
  });

  it('rejects every action from the wrong role', () => {
    for (const [action, t] of Object.entries(LISTING_TRANSITIONS)) {
      for (const role of ROLES.filter((r) => r !== t.role)) {
        expect(() => checkTransition(LISTING_TRANSITIONS, action, t.from[0], role)).toThrow(TransitionError);
      }
    }
  });

  it('rejects every action from a status not listed as its origin', () => {
    for (const [action, t] of Object.entries(LISTING_TRANSITIONS)) {
      for (const status of LISTING_STATUSES.filter((s) => !(t.from as readonly string[]).includes(s))) {
        try {
          checkTransition(LISTING_TRANSITIONS, action, status, t.role);
          fail(`${action} from ${status} should fail`);
        } catch (e) {
          expect((e as TransitionError).kind).toBe('STATE');
        }
      }
    }
  });

  it('cannot recycle a batch that was never received, or cancel after collection', () => {
    expect(() => checkTransition(BATCH_TRANSITIONS, 'recycle', 'DISPATCHED', 'RECYCLER')).toThrow(/Cannot recycle/);
    expect(() => checkTransition(LISTING_TRANSITIONS, 'cancel', 'COLLECTED', 'GENERATOR')).toThrow(/Cannot cancel/);
  });
});
