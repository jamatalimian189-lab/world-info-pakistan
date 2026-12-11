import { desc, isNotNull } from 'drizzle-orm';
import { connect } from '../../db/index.ts';
import { posts } from '../../db/schema.ts';
import { json } from '../lib/admin.mjs';

export const config = { path: '/api/published-posts' };

export default async (request) => {
  if (request.method !== 'GET') return json({ error: 'method' }, 405, { Allow: 'GET' });
  try {
    const published = await connect().select({ id: posts.id, content: posts.published, publishedAt: posts.publishedAt })
      .from(posts).where(isNotNull(posts.publishedAt)).orderBy(desc(posts.publishedAt));
    return json({ posts: published });
  } catch {
    return json({ error: 'unavailable' }, 503);
  }
};
