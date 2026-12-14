import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { verifyRequestOrigin } from '@netlify/identity';

export const sessionCookie = 'wip_admin';
export const sessionCookieSettings = 'Path=/api/admin; HttpOnly; Secure; SameSite=Strict';
export const sessionSeconds = 1800;

// The admin password lives only in the ADMIN_PASSWORD Netlify environment secret.
export function adminPassword() {
  const value = process.env.ADMIN_PASSWORD;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function passwordMatches(entered, expected = adminPassword()) {
  if (!expected || typeof entered !== 'string') return false;
  const digest = (value) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(entered), digest(expected));
}

const sessions = () => getStore({ name: 'admin-sessions', consistency: 'strong' });
const tokenPattern = /^[\w-]{43}$/;

// Session keys are bound to the current password, so changing ADMIN_PASSWORD signs out every existing session.
const sessionKey = (token, password) => createHmac('sha256', password).update(token).digest('hex');

export async function createSession() {
  const password = adminPassword();
  if (!password) throw new Error('Admin password is not configured');
  const token = randomBytes(32).toString('base64url');
  await sessions().setJSON(sessionKey(token, password), { expiresAt: Date.now() + sessionSeconds * 1000 });
  return token;
}

export async function endSession(token) {
  const password = adminPassword();
  if (!password || typeof token !== 'string' || !tokenPattern.test(token)) return;
  await sessions().delete(sessionKey(token, password));
}

export async function signedIn(context) {
  const password = adminPassword();
  const token = context?.cookies?.get(sessionCookie);
  if (!password || typeof token !== 'string' || !tokenPattern.test(token)) return false;
  const key = sessionKey(token, password);
  const session = await sessions().get(key, { type: 'json' });
  if (!session) return false;
  if (!Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now()) {
    await sessions().delete(key).catch(() => {});
    return false;
  }
  return true;
}

export function json(data, status = 200, extraHeaders = {}) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extraHeaders },
  });
}

export async function readAction(request, limit) {
  try {
    verifyRequestOrigin(request);
  } catch {
    return json({ error: 'origin' }, 403);
  }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return json({ error: 'invalid' }, 415);
  }
  if (Number(request.headers.get('content-length')) > limit) {
    return json({ error: 'invalid' }, 413);
  }
  try {
    const body = await request.text();
    if (Buffer.byteLength(body) > limit) return json({ error: 'invalid' }, 413);
    const data = JSON.parse(body);
    if (!data || typeof data.action !== 'string') return json({ error: 'invalid' }, 400);
    return data;
  } catch {
    return json({ error: 'invalid' }, 400);
  }
}
