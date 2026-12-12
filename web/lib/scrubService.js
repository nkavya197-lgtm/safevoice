import { scrubWithRules } from './ruleScrubber.js';
import { scrubWithGemini } from './gemini.js';

/** Gemini-first, rule fallback. The AI assists; it never gates submission. */
export async function analyse({ title, category, text }, fetchImpl) {
  const ai = await scrubWithGemini({ title, category, text }, fetchImpl);
  if (ai) return ai;
  return scrubWithRules(text);
}

export const CATEGORIES = ['Harassment', 'Fraud', 'Safety', 'Corruption', 'Discrimination', 'Other'];
export const STATUSES = ['RECEIVED', 'UNDER_REVIEW', 'ACTION_TAKEN', 'CLOSED'];
