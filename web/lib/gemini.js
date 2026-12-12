/**
 * Gemini-first scrubbing via REST. Returns a validated scrub result or null
 * on any failure (no key, network error, invalid output) so the caller can
 * fall back to the deterministic rule engine. The API key travels in a
 * header, never in the URL, and is never logged.
 */

const MODEL = 'gemini-3.8-flash';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

function buildPrompt({ title, category, text }) {
  return `You protect whistleblowers. Rewrite the complaint below so the writer cannot be
identified from their words: remove or generalise names, contact details, IDs,
relationship phrases ("my manager"), exact dates/times, specific locations,
small-team details, and distinctive phrasing — while keeping every fact that
matters for an investigation. Reply with ONLY a JSON object, no markdown, with keys:
scrubbedText (string), riskBefore (integer 0-100, identifiability of the original),
riskAfter (integer 0-100, identifiability of your rewrite),
changes (array of objects with keys type, original, replacement, reason;
reason is one short sentence explaining how the original could identify the writer).

Category: ${category}
Title: ${title}
Complaint: ${text}`;
}

/** Parse + validate a Gemini generateContent response body. Null if invalid. */
export function parseGeminiResponse(body) {
  try {
    let text = body?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const json = JSON.parse(text);
    const scrubbedText = String(json.scrubbedText || '').trim();
    const riskBefore = json.riskBefore;
    const riskAfter = json.riskAfter;
    if (!scrubbedText ||
        !Number.isInteger(riskBefore) || riskBefore < 0 || riskBefore > 100 ||
        !Number.isInteger(riskAfter) || riskAfter < 0 || riskAfter > 100 ||
        !Array.isArray(json.changes)) {
      return null;
    }
    const changes = json.changes
      .filter((c) => c && typeof c === 'object')
      .map((c) => ({
        type: String(c.type || 'REWRITE'),
        original: String(c.original || ''),
        replacement: String(c.replacement || ''),
        reason: String(c.reason || 'This detail could help identify the writer.'),
      }));
    return { scrubbedText, riskBefore, riskAfter, changes, source: 'GEMINI' };
  } catch {
    return null;
  }
}

/**
 * Attempt AI scrubbing. `fetchImpl` is injectable for tests.
 * Returns the result or null (caller falls back to rules).
 */
export async function scrubWithGemini({ title, category, text }, fetchImpl = fetch) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let res;
    try {
      res = await fetchImpl(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildPrompt({ title, category, text }) }] }],
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return null;
    return parseGeminiResponse(await res.json());
  } catch {
    return null; // network error / timeout / bad JSON → rule fallback
  }
}
