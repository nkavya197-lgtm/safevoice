import { clearCookieHeader } from '../../../lib/auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': clearCookieHeader(request) } });
}
