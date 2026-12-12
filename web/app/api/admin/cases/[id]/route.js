import { getStore } from '../../../../../lib/store.js';
import { currentUser } from '../../../../../lib/auth.js';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  if (!currentUser(request)) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const { id } = await params;
  const store = await getStore();
  const found = await store.getCase(id);
  if (!found) return Response.json({ error: 'Case not found' }, { status: 404 });
  const { trackingCodeHash, ...rest } = found;
  return Response.json(rest);
}
