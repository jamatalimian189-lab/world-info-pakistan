import { getDatabase } from '@netlify/database';
import { drizzle } from 'drizzle-orm/netlify-db';

export function connect() {
  return drizzle({ client: getDatabase() });
}
