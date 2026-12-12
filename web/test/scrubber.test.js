import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrubWithRules, scoreResidual } from '../lib/ruleScrubber.js';

const LOADED = 'I am the only woman in a team of 4. My manager Mr. Ramesh Kumar harassed me ' +
  'on 12 Dec 2026 at 4:15 PM in room 204, Vizag branch. Contact me at test@example.com or 9876543210.';

test('rule scrubber removes direct identifiers', () => {
  const r = scrubWithRules(LOADED);
  assert.ok(!r.scrubbedText.includes('test@example.com'));
  assert.ok(!r.scrubbedText.includes('9876543210'));
  assert.ok(!r.scrubbedText.includes('Ramesh Kumar'));
  assert.ok(!r.scrubbedText.includes('room 204'));
  assert.ok(!r.scrubbedText.includes('Vizag branch'));
  assert.ok(!/my manager/i.test(r.scrubbedText));
  assert.ok(r.scrubbedText.includes('a senior colleague'));
});

test('risk score drops sharply after scrubbing', () => {
  const r = scrubWithRules(LOADED);
  assert.equal(r.riskBefore, 100);
  assert.ok(r.riskAfter <= 10, `riskAfter=${r.riskAfter}`);
  assert.equal(r.source, 'RULE');
});

test('every change is explained', () => {
  const r = scrubWithRules(LOADED);
  assert.ok(r.changes.length >= 8, `changes=${r.changes.length}`);
  for (const c of r.changes) {
    assert.ok(c.type && c.original && c.replacement && c.reason.length > 10, JSON.stringify(c));
  }
  const types = new Set(r.changes.map((c) => c.type));
  for (const t of ['EMAIL', 'PHONE_OR_ID', 'PERSON_NAME', 'RELATIONSHIP', 'EXACT_DATE', 'EXACT_TIME', 'UNIQUE_ROLE', 'SMALL_TEAM', 'LOCATION']) {
    assert.ok(types.has(t), `missing change type ${t}`);
  }
});

test('clean text passes through unchanged with zero risk', () => {
  const clean = 'A senior colleague repeatedly shouts at junior staff during meetings.';
  const r = scrubWithRules(clean);
  assert.equal(r.scrubbedText, clean);
  assert.equal(r.riskBefore, 0);
  assert.equal(r.riskAfter, 0);
  assert.equal(r.changes.length, 0);
});

test('scoreResidual scores without modifying', () => {
  assert.equal(scoreResidual(''), 0);
  assert.ok(scoreResidual('mail me at a@b.com') >= 30);
  assert.equal(scoreResidual('nothing identifying here'), 0);
});

test('capitalised name pairs are scrubbed, sentence starts are not', () => {
  const r = scrubWithRules('The approval was signed by Priya Sharma yesterday.');
  assert.ok(!r.scrubbedText.includes('Priya Sharma'));
  const r2 = scrubWithRules('Safety Checks were skipped again.');
  assert.ok(r2.scrubbedText.includes('Safety Checks'));
});
