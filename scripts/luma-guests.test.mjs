import { describe, expect, it } from 'vitest';
import { collectGuests } from './luma-guests.mjs';

const guest = (id, time = null) => ({ id, approval_status: 'approved', user_name: 'Test Guest', user_email: `${id}@example.com`, event_tickets: [{ checked_in_at: time }] });

describe('Luma MCP pagination', () => {
  it('reads every page and only uses real ticket check-in timestamps', async () => {
    const requests = [];
    const result = await collectGuests(async (args) => {
      requests.push(args);
      return args.cursor ? { entries: [guest('b', '2026-09-19T06:00:00Z')], has_more: false } : { entries: [guest('a')], has_more: true, next_cursor: 'page-2' };
    }, 'evt-test');
    expect(requests).toHaveLength(2);
    expect(result.map((g) => g.checkedInAt)).toEqual([null, '2026-09-19T06:00:00Z']);
    expect(requests[1].cursor).toBe('page-2');
  });
  it('rejects a partial snapshot when a page fails or repeats its cursor', async () => {
    await expect(collectGuests(async () => ({ entries: [guest('a')], has_more: true, next_cursor: 'loop' }), 'evt-test')).rejects.toThrow('pagination');
    await expect(collectGuests(async () => ({ entries: [guest('a')], has_more: true }), 'evt-test')).rejects.toThrow('pagination');
  });
});
