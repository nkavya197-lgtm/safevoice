import { analyse, CATEGORIES } from '../../../lib/scrubService.js';

export const dynamic = 'force-dynamic';

/** Scrub a draft. Stores nothing; the original never leaves this request. */
export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const title = String(body.title || '').trim().slice(0, 200);
  const category = CATEGORIES.includes(body.category) ? body.category : 'Other';
  const text = String(body.text || '').trim();
  if (!text) return Response.json({ error: 'Report text is required' }, { status: 400 });
  if (text.length > 10000) return Response.json({ error: 'Report text is too long (max 10000 characters)' }, { status: 400 });
  const result = await analyse({ title, category, text });
  return Response.json(result);
}
