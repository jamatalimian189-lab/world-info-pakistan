import { getLegacyContent } from '../lib/legacy-content.mjs';

export default async (request) => {
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  return Response.json(await getLegacyContent(), { headers: {
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  } });
};
