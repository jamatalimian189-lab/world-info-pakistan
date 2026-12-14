import {
  adminPassword, createSession, endSession, json, passwordMatches, readAction, sessionCookie, sessionCookieSettings,
  sessionSeconds,
} from '../lib/admin.mjs';

export const config = {
  path: '/api/admin/auth',
  rateLimit: { action: 'rate_limit', windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

const clearCookies = [
  `${sessionCookie}=; ${sessionCookieSettings}; Max-Age=0`,
  `nf_jwt=; ${sessionCookieSettings}; Max-Age=0`,
];

export default async (request, context) => {
  if (request.method !== 'POST') return json({ error: 'method' }, 405, { Allow: 'POST' });
  const data = await readAction(request, 5000);
  if (data instanceof Response) return data;
  if (!adminPassword()) return json({ error: 'unavailable' }, 503);

  try {
    if (data.action === 'logout') {
      await endSession(context.cookies.get(sessionCookie)).catch(() => {});
      const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      for (const value of clearCookies) headers.append('Set-Cookie', value);
      return Response.json({ ok: true }, { status: 200, headers });
    }
    if (data.action !== 'login') return json({ error: 'invalid' }, 400);
    if (typeof data.password !== 'string' || !data.password || data.password.length > 256) {
      return json({ error: 'invalid' }, 400);
    }
    if (!passwordMatches(data.password)) return json({ error: 'password' }, 401);

    const token = await createSession();
    return json({ ok: true }, 200, {
      'Set-Cookie': `${sessionCookie}=${token}; ${sessionCookieSettings}; Max-Age=${sessionSeconds}`,
    });
  } catch {
    return json({ error: 'unavailable' }, 503);
  }
};
