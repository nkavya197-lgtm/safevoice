import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateTrackingCode, hashCode, codeMatches, normaliseCode } from '../lib/codes.js';

test('tracking codes have SV-XXXX-XXXX-XXXX format and are unique', () => {
  const codes = new Set(Array.from({ length: 200 }, generateTrackingCode));
  assert.equal(codes.size, 200);
  for (const c of codes) assert.match(c, /^SV-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
});

test('hash is SHA-256 hex and normalisation is case/space-insensitive', () => {
  assert.match(hashCode('SV-DEMO-0001'), /^[0-9a-f]{64}$/);
  assert.equal(hashCode(' sv-demo-0001 '), hashCode('SV-DEMO-0001'));
  assert.equal(normaliseCode(' sv-demo-0001 '), 'SV-DEMO-0001');
});

test('codeMatches accepts the right code, rejects wrong and unknown', () => {
  const stored = hashCode('SV-DEMO-0001');
  assert.equal(codeMatches('SV-DEMO-0001', stored), true);
  assert.equal(codeMatches('sv-demo-0001', stored), true);
  assert.equal(codeMatches('SV-DEMO-0002', stored), false);
  assert.equal(codeMatches('SV-DEMO-0001', null), false);
  assert.equal(codeMatches('', stored), false);
});
