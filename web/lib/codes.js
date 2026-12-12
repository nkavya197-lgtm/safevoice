import crypto from 'node:crypto';

/** Tracking codes: SV-XXXX-XXXX-XXXX, stored only as SHA-256 hashes. */

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I ambiguity

export function generateTrackingCode() {
  const bytes = crypto.randomBytes(12);
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]);
  return `SV-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export function normaliseCode(code) {
  return String(code || '').trim().toUpperCase();
}

export function hashCode(code) {
  return crypto.createHash('sha256').update(normaliseCode(code)).digest('hex');
}

/**
 * Constant-work comparison of a candidate code against a stored hash.
 * Always performs the same hashing + timingSafeEqual work, including when
 * there is no stored hash (unknown code), so timing reveals nothing.
 */
export function codeMatches(candidate, storedHashHex) {
  const candidateHash = Buffer.from(hashCode(candidate), 'hex');
  const stored = storedHashHex
    ? Buffer.from(storedHashHex, 'hex')
    : Buffer.alloc(candidateHash.length); // dummy target, same work
  const equal = stored.length === candidateHash.length &&
    crypto.timingSafeEqual(candidateHash, stored);
  return Boolean(storedHashHex) && equal;
}
