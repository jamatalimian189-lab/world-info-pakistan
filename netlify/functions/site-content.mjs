import { getStore } from "@netlify/blobs";
export default async (request) => {
  const store = getStore("world-info-pakistan-content");
  const key = "published-changes";
  if (request.method === "GET") {
    const saved = await store.get(key, { type: "json" });
    return new Response(JSON.stringify(saved || { site: "WIP1", changes: [] }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" } });
  }
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) return new Response("Netlify میں ADMIN_PASSWORD مقرر نہیں کیا گیا۔", { status: 503 });
  const supplied = request.headers.get("x-admin-password") || "";
  if (supplied.length !== secret.length || supplied !== secret) return new Response("Unauthorized", { status: 401 });
  let data; try { data = await request.json(); } catch { return new Response("Invalid JSON", { status: 400 }); }
  if (!data || data.site !== "WIP1" || !Array.isArray(data.changes) || data.changes.length > 100) return new Response("Invalid update code", { status: 400 });
  await store.setJSON(key, data);
  return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
};
