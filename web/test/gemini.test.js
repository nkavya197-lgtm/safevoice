import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGeminiResponse, scrubWithGemini } from '../lib/gemini.js';
import { analyse } from '../lib/scrubService.js';

function geminiBody(obj) {
  return { candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] };
}

test('parseGeminiResponse accepts valid structured output', () => {
  const r = parseGeminiResponse(geminiBody({
    scrubbedText: 'A senior colleague harassed me recently.',
    riskBefore: 88, riskAfter: 12,
    changes: [{ type: 'RELATIONSHIP', original: 'my manager', replacement: 'a senior colleague', reason: 'Narrows the team.' }],
  }));
  assert.equal(r.source, 'GEMINI');
  assert.equal(r.riskBefore, 88);
  assert.equal(r.changes.length, 1);
});

test('parseGeminiResponse rejects invalid output', () => {
  assert.equal(parseGeminiResponse(geminiBody({ scrubbedText: '', riskBefore: 1, riskAfter: 1, changes: [] })), null);
  assert.equal(parseGeminiResponse(geminiBody({ scrubbedText: 'x', riskBefore: 101, riskAfter: 1, changes: [] })), null);
  assert.equal(parseGeminiResponse(geminiBody({ scrubbedText: 'x', riskBefore: 1, riskAfter: 1 })), null);
  assert.equal(parseGeminiResponse({}), null);
  assert.equal(parseGeminiResponse(null), null);
});

test('scrubWithGemini returns null without an API key', async () => {
  delete process.env.GEMINI_API_KEY;
  const r = await scrubWithGemini({ title: 't', category: 'Other', text: 'hello' },
    async () => { throw new Error('should not be called'); });
  assert.equal(r, null);
});

test('analyse falls back to rules when Gemini fetch fails', async () => {
  process.env.GEMINI_API_KEY = 'test-key-not-real';
  try {
    const r = await analyse(
      { title: 't', category: 'Harassment', text: 'My manager shouted at me. Mail a@b.com' },
      async () => { throw new Error('network down'); });
    assert.equal(r.source, 'RULE');
    assert.ok(!r.scrubbedText.includes('a@b.com'));
    assert.ok(r.riskAfter < r.riskBefore);
  } finally {
    delete process.env.GEMINI_API_KEY;
  }
});

test('analyse uses Gemini when it returns valid output', async () => {
  process.env.GEMINI_API_KEY = 'test-key-not-real';
  try {
    const fakeFetch = async () => ({
      ok: true,
      json: async () => geminiBody({
        scrubbedText: 'A senior colleague shouted at me.',
        riskBefore: 70, riskAfter: 8, changes: [],
      }),
    });
    const r = await analyse({ title: 't', category: 'Harassment', text: 'My manager shouted at me.' }, fakeFetch);
    assert.equal(r.source, 'GEMINI');
    assert.equal(r.riskAfter, 8);
  } finally {
    delete process.env.GEMINI_API_KEY;
  }
});
