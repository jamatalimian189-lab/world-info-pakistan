import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

type Entry = { kind: 'news' | 'article' | 'information'; title: string; body: string };

export const posts = pgTable('posts', {
  id: uuid().defaultRandom().primaryKey(),
  revision: uuid().defaultRandom().notNull(),
  draft: jsonb().$type<Entry>().notNull(),
  published: jsonb().$type<Entry>(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true, mode: 'string' }),
});

export const siteUpdates = pgTable('site_updates', {
  id: text().primaryKey(),
  content: jsonb().notNull(),
});
