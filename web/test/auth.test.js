import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCredentials, createSessionToken, verifySessionToken } from '../lib/auth.js';

test('demo credentials work, wrong ones do not', () => {
  assert.deepEqual(checkCredentials('admin', 'admin123'), { username: 'admin', role: 'ADMIN' });
  assert.deepEqual(checkCredentials('investigator', 'investigator123'), { username: 'investigator', role: 'INVESTIGATOR' });
  assert.equal(checkCredentials('admin', 'wrong'), null);
  assert.equal(checkCredentials('nobody', 'admin123'), null);
});

test('session token round-trips and tampering is rejected', () => {
  const token = createSessionToken({ username: 'admin', role: 'ADMIN' });
  assert.deepEqual(verifySessionToken(token), { username: 'admin', role: 'ADMIN' });
  const [payload, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ u: 'admin', role: 'ADMIN', exp: 9999999999 })).toString('base64url');
  assert.equal(verifySessionToken(`${forged}.${sig}`), null);
  assert.equal(verifySessionToken('garbage'), null);
  assert.equal(verifySessionToken(null), null);
  assert.ok(payload.length > 0);
});
