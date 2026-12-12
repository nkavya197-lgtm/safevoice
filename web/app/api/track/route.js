import { getStore } from '../../../lib/store.js';
import { hashCode, codeMatches, normaliseCode } from '../../../lib/codes.js';

export const dynamic = 'force-dynamic';

/**
 * Anonymous status lookup by tracking code. A wrong code gets a generic
 * 404; the hash comparison does constant work either way. The code is
 * accepted via POST body (preferred) or ?code= for convenience, and is
 * never logged by this app.
 */
async function lookup(code) {
  const store = await getStore();
  const found = normaliseCode(code) ? await store.findByCodeHash(hashCode(code)) : null;
  // Constant-work verification (also runs the dummy path when not found).
  const ok = codeMatches(code, found ? found.trackingCodeHash : null);
  if (!found || !ok) return null;
  return {
    title: found.title, category: found.category, status: found.status,
    createdAt: found.createdAt, updatedAt: found.updatedAt,
    updates: found.updates,
  };
}

export async function GET(request) {
  const code = new URL(request.url).searchParams.get('code') || '';
  const result = await lookup(code);
  if (!result) return Response.json({ error: 'No case found for that tracking code' }, { status: 404 });
  return Response.json(result);
}

export async function POST(request) {
  let body = {};
  try { body = await request.json(); } catch { /* fall through to 404 */ }
  const result = await lookup(body.code || '');
  if (!result) return Response.json({ error: 'No case found for that tracking code' }, { status: 404 });
  return Response.json(result);
}
