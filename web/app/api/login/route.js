import { checkCredentials, createSessionToken, sessionCookieHeader } from '../../../lib/auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const user = checkCredentials(body.username, body.password);
  if (!user) return Response.json({ error: 'Invalid username or password' }, { status: 401 });
  const token = createSessionToken(user);
  return Response.json(user, { headers: { 'Set-Cookie': sessionCookieHeader(request, token) } });
}
