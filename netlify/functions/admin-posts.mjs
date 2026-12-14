import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { connect } from '../../db/index.ts';
import { posts } from '../../db/schema.ts';
import { adminPassword, json, readAction, signedIn } from '../lib/admin.mjs';
import { getLegacyContent, publishLegacyContent, validLegacyContent } from '../lib/legacy-content.mjs';

export const config = { path: '/api/admin/posts' };

export default async (request, context) => {
  if (!['GET', 'POST'].includes(request.method)) return json({ error: 'method' }, 405, { Allow: 'GET, POST' });
  if (!adminPassword()) return json({ error: 'unavailable' }, 503);
  try {
    if (!(await signedIn(context))) return json({ error: 'session' }, 401);
  } catch {
    return json({ error: 'unavailable' }, 503);
  }

  try {
    if (request.method === 'GET') {
      if (new URL(request.url).searchParams.has('legacy')) return json(await getLegacyContent());
      return json({ posts: await connect().select().from(posts).orderBy(desc(posts.updatedAt)) });
    }

    const data = await readAction(request, 192000);
    if (data instanceof Response) return data;
    if (data.action === 'publish-legacy') {
      if (!validLegacyContent(data.content)) return json({ error: 'legacy' }, 400);
      await publishLegacyContent(data.content);
      return json({ ok: true });
    }
    if (!['draft', 'publish'].includes(data.action)) return json({ error: 'invalid' }, 400);
    const { kind } = data;
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    const body = typeof data.body === 'string' ? data.body.trim() : '';
    if (!['news', 'article', 'information'].includes(kind) || !title || title.length > 180 || !body || body.length > 12000 ||
        title.includes('\0') || body.includes('\0')) return json({ error: 'invalid' }, 400);

    const draft = { kind, title, body };
    const now = new Date().toISOString();
    const values = { draft, updatedAt: now, revision: randomUUID() };
    if (data.action === 'publish') Object.assign(values, { published: draft, publishedAt: now });

    if (data.id === undefined) {
      const [post] = await connect().insert(posts).values(values).returning();
      return json({ post }, 201);
    }
    const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
    if (typeof data.id !== 'string' || !uuid.test(data.id) || typeof data.revision !== 'string' || !uuid.test(data.revision)) {
      return json({ error: 'invalid' }, 400);
    }
    const [post] = await connect().update(posts).set(values)
      .where(and(eq(posts.id, data.id), eq(posts.revision, data.revision))).returning();
    return post ? json({ post }) : json({ error: 'conflict' }, 409);
  } catch {
    return json({ error: 'unavailable' }, 503);
  }
};
