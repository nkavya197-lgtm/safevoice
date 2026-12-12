import { getStore } from '../../../../../../lib/store.js';
import { currentUser } from '../../../../../../lib/auth.js';
import { STATUSES } from '../../../../../../lib/scrubService.js';

export const dynamic = 'force-dynamic';

/** Status workflow with an optional public note (visible via tracking code). Audited. */
export async function POST(request, { params }) {
  const user = currentUser(request);
  if (!user) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const { id } = await params;
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!STATUSES.includes(body.status)) {
    return Response.json({ error: `Status must be one of ${STATUSES.join(', ')}` }, { status: 400 });
  }
  const note = String(body.note || '').trim().slice(0, 1000);
  const store = await getStore();
  const updated = await store.updateStatus(id, body.status, note, user.username);
  if (!updated) return Response.json({ error: 'Case not found' }, { status: 404 });
  const { trackingCodeHash, ...rest } = updated;
  return Response.json(rest);
}
