import { currentUser } from '../../../lib/auth.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = currentUser(request);
  if (!user) return Response.json({ error: 'Not logged in' }, { status: 401 });
  return Response.json(user);
}
