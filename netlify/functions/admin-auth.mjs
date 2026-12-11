import { acceptInvite, getIdentityConfig, recoverPassword, requestPasswordRecovery } from '@netlify/identity';
import { adminEmail, isOwner, json, readAction } from '../lib/admin.mjs';

const cookie = 'nf_jwt';
const cookieSettings = 'Path=/api/admin; HttpOnly; Secure; SameSite=Strict';

export const config = {
  path: '/api/admin/auth',
  rateLimit: { action: 'rate_limit', windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

export default async (request, context) => {
  if (request.method !== 'POST') return json({ error: 'method' }, 405, { Allow: 'POST' });
  const data = await readAction(request, 5000);
  if (data instanceof Response) return data;
  const email = adminEmail();
  const identity = getIdentityConfig();
  if (!email || !identity) return json({ error: 'unavailable' }, 503);

  try {
    if (data.action === 'logout') {
      const token = context.cookies.get(cookie);
      if (token) {
        await fetch(`${identity.url}/logout`, {
          method: 'POST', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(3000), redirect: 'error',
        }).catch(() => {});
      }
      return json({ ok: true }, 200, { 'Set-Cookie': `${cookie}=; ${cookieSettings}; Max-Age=0` });
    }
    if (data.action === 'request-recovery') {
      await requestPasswordRecovery(email);
      return json({ ok: true });
    }
    if (typeof data.password !== 'string' || !data.password || data.password.length > 256) {
      return json({ error: 'invalid' }, 400);
    }
    if (data.action === 'accept-invite' || data.action === 'reset-password') {
      if (typeof data.token !== 'string' || !data.token || data.token.length > 1024 || data.password.length < 12) {
        return json({ error: 'invalid' }, 400);
      }
      const user = await (data.action === 'accept-invite' ? acceptInvite : recoverPassword)(data.token, data.password);
      if (!isOwner(user, email)) return json({ error: 'link' }, 403);
      return json({ ok: true });
    }
    if (data.action !== 'login') return json({ error: 'invalid' }, 400);

    const result = await fetch(`${identity.url}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'password', username: email, password: data.password }),
      signal: AbortSignal.timeout(8000), redirect: 'error',
    });
    if (result.status === 429) return json({ error: 'limit' }, 429);
    if (!result.ok) return result.status >= 500 ? json({ error: 'unavailable' }, 503) : json({ error: 'password' }, 401);

    const session = await result.json();
    if (typeof session.access_token !== 'string' || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(session.access_token) ||
        !Number.isFinite(session.expires_in) || session.expires_in < 1) return json({ error: 'unavailable' }, 503);

    return json({ ok: true }, 200, {
      'Set-Cookie': `${cookie}=${session.access_token}; ${cookieSettings}; Max-Age=${Math.min(1800, Math.floor(session.expires_in))}`,
    });
  } catch (error) {
    if (error.status === 429) return json({ error: 'limit' }, 429);
    if (error.status >= 400 && error.status < 500 && ['accept-invite', 'reset-password'].includes(data.action)) {
      return json({ error: 'link' }, 400);
    }
    return json({ error: 'unavailable' }, 503);
  }
};
