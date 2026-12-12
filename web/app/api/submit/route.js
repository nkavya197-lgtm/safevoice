import { getStore } from '../../../lib/store.js';
import { generateTrackingCode, hashCode } from '../../../lib/codes.js';
import { CATEGORIES } from '../../../lib/scrubService.js';
import { scoreResidual } from '../../../lib/ruleScrubber.js';

export const dynamic = 'force-dynamic';

function clampRisk(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
}

/**
 * Submit the reporter-approved scrubbed text. The original is never sent
 * here and never stored. Returns the one-time tracking code; only its
 * SHA-256 hash is persisted.
 */
export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const title = String(body.title || '').trim().slice(0, 200) || 'Untitled report';
  const category = CATEGORIES.includes(body.category) ? body.category : 'Other';
  const scrubbedText = String(body.scrubbedText || '').trim();
  if (!scrubbedText) return Response.json({ error: 'Scrubbed text is required' }, { status: 400 });
  if (scrubbedText.length > 10000) return Response.json({ error: 'Text is too long (max 10000 characters)' }, { status: 400 });
  const source = body.source === 'GEMINI' ? 'GEMINI' : 'RULE';
  const riskAfter = clampRisk(body.riskAfter, scoreResidual(scrubbedText));
  const riskBefore = clampRisk(body.riskBefore, riskAfter);

  const trackingCode = generateTrackingCode();
  const store = await getStore();
  const created = await store.createCase({
    title, category, scrubbedText, riskBefore, riskAfter, source,
    trackingCodeHash: hashCode(trackingCode),
  });
  return Response.json({ trackingCode, status: created.status, category: created.category }, { status: 201 });
}
