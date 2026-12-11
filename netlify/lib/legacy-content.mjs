import { getStore } from '@netlify/blobs';
import { eq } from 'drizzle-orm';
import { connect } from '../../db/index.ts';
import { siteUpdates } from '../../db/schema.ts';

export async function getLegacyContent() {
  try {
    const [saved] = await connect().select().from(siteUpdates).where(eq(siteUpdates.id, 'published-changes'));
    if (saved) return saved.content;
  } catch {}
  const legacy = getStore('world-info-pakistan-content');
  return await legacy.get('published-changes', { type: 'json' }) ?? { site: 'WIP1', changes: [] };
}

export async function publishLegacyContent(content) {
  await connect().insert(siteUpdates).values({ id: 'published-changes', content })
    .onConflictDoUpdate({ target: siteUpdates.id, set: { content } });
}

export function validLegacyContent(data) {
  const text = (value, max) => typeof value === 'string' && value.length <= max;
  return data?.site === 'WIP1' && Array.isArray(data.changes) && data.changes.length <= 100 &&
    data.changes.every((change) => {
      if (change?.type === 'replaceText') return text(change.find, 1000) && change.find.length > 0 && text(change.replace, 5000);
      if (change?.type === 'appendSection') return text(change.title, 200) && text(change.text, 12000);
      if (change?.type === 'setPageTitle') return text(change.text, 200);
      if (change?.type === 'addImage') return text(change.url, 2048) && /^https:\/\//i.test(change.url) &&
        (change.alt === undefined || text(change.alt, 300));
      return false;
    });
}
