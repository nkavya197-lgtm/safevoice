import crypto from 'node:crypto';

/**
 * Demo investigator accounts + HMAC-signed cookie session.
 * Passwords are env-overridable; the session secret comes from
 * SESSION_SECRET (a documented demo default is used when unset — set a real
 * secret for any non-demo deployment).
 */

const USERS = {
  admin: { role: 'ADMIN', password: () => process.env.ADMIN_PASSWORD || 'admin123' },
  investigator: { role: 'INVESTIGATOR', password: () => process.env.INVESTIGATOR_PASSWORD || 'investigator123' },
};

export const SESSION_COOKIE = 'sv_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;

function secret() {
  return process.env.SESSION_SECRET || 'safevoice-demo-secret-change-me';
}

function sign(payloadB64) {
  return crypto.createHmac('sha256', secret()).update(payloadB64).digest('base64url');
}

/** Returns { username, role } on success, null on bad credentials. */
export function checkCredentials(username, password) {
  const user = USERS[String(username || '').trim().toLowerCase()];
  // Constant-work compare even for unknown users.
  const expected = Buffer.from(user ? user.password() : 'not-a-real-password');
  const given = Buffer.from(String(password || ''));
  const match = expected.length === given.length && crypto.timingSafeEqual(expected, given);
  if (!user || !match) return null;
  return { username: String(username).trim().toLowerCase(), role: user.role };
}

export function createSessionToken({ username, role }) {
  const payload = Buffer.from(JSON.stringify({
    u: username, role, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** Verify a session token. Returns { username, role } or null. */
export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.u || !data.role || data.exp < Math.floor(Date.now() / 1000)) return null;
    return { username: data.u, role: data.role };
  } catch {
    return null;
  }
}

/** Read the logged-in user from a request's cookies, or null. */
export function currentUser(request) {
  const cookieHeader = request.headers.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) return verifySessionToken(decodeURIComponent(rest.join('=')));
  }
  return null;
}

export function sessionCookieHeader(request, token) {
  const secure = request.headers.get('x-forwarded-proto') === 'https';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure ? '; Secure' : ''}`;
}

export function clearCookieHeader(request) {
  const secure = request.headers.get('x-forwarded-proto') === 'https';
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}
