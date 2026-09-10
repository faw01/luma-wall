export async function collectGuests(readPage, eventId) {
  const guests = new Map();
  const cursors = new Set();
  let cursor;
  do {
    const page = await readPage({ event_id: eventId, approval_status: 'approved', limit: 50, ...(cursor ? { cursor } : {}) });
    if (!page || !Array.isArray(page.entries) || typeof page.has_more !== 'boolean') throw new Error('Luma returned an invalid guest page. The previous roster was kept.');
    for (const row of page.entries) {
      if (!row || row.approval_status !== 'approved') continue;
      if (typeof row.id !== 'string' || typeof row.user_name !== 'string' || typeof row.user_email !== 'string' || !Array.isArray(row.event_tickets)) throw new Error('Luma returned an incomplete guest. The previous roster was kept.');
      let checkedInAt = null;
      for (const ticket of row.event_tickets) {
        const time = ticket?.checked_in_at;
        if (time == null) continue;
        if (typeof time !== 'string' || !Number.isFinite(Date.parse(time))) throw new Error('Luma returned an invalid check-in timestamp.');
        if (checkedInAt === null || Date.parse(time) < Date.parse(checkedInAt)) checkedInAt = time;
      }
      guests.set(row.id, { id: row.id, name: row.user_name, email: row.user_email, checkedInAt });
    }
    if (!page.has_more) break;
    cursor = page.next_cursor;
    if (typeof cursor !== 'string' || !cursor || cursors.has(cursor) || cursors.size >= 100) throw new Error('Luma guest pagination did not finish. The previous roster was kept.');
    cursors.add(cursor);
  } while (true);
  return [...guests.values()];
}
