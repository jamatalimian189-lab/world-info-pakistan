import { getUser, verifyRequestOrigin } from '@netlify/identity';

export function adminEmail() {
  return process.env.ADMIN_LOGIN_EMAIL?.trim().toLowerCase();
}

export function isOwner(user, email = adminEmail()) {
  return Boolean(email && user?.confirmedAt && user.email?.toLowerCase() === email);
}

export async function signedIn() {
  return isOwner(await getUser());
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
