// Merry Binmas: proxy to the WhenIsBins API.
// Lookup creation is blocked for unapproved browser origins, so the page
// calls these /api routes and the Worker calls WhenIsBins server-to-server
// (no Origin header). Docs: https://whenisbins.com/v1/guide

const API = "https://whenisbins.com/v1";
const LOOKUP_FIELDS = ["postcode", "property", "property_id", "street", "locality", "normal_weekday", "property_type"];
const MAX_LEN = { property: 300, property_id: 128, street: 200, locality: 200 };
const PASS_HEADERS = ["content-type", "retry-after", "etag", "location", "x-lookup-cursor"];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    try {
      const path = url.pathname.slice(4); // strip "/api"

      // GET /api/addresses?postcode=...&q=...
      if (path === "/addresses" && request.method === "GET") {
        const postcode = (url.searchParams.get("postcode") || "").trim();
        if (!/^[A-Za-z0-9 ]{5,8}$/.test(postcode)) return json({ detail: "Please enter a full UK postcode." }, 400);
        const qs = new URLSearchParams({ postcode });
        const q = url.searchParams.get("q");
        if (q) qs.set("q", q.slice(0, 100));
        return upstream(env, `/addresses?${qs}`);
      }

      // POST /api/lookups  (only the fields WhenIsBins accepts)
      if (path === "/lookups" && request.method === "POST") {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") return json({ detail: "Bad request." }, 400);
        const clean = {};
        for (const k of LOOKUP_FIELDS) if (typeof body[k] === "string" && body[k].trim()) clean[k] = body[k].trim().slice(0, MAX_LEN[k] || 40);
        if (body.allow_postcode_representative === true) clean.allow_postcode_representative = true;
        if (!clean.postcode) return json({ detail: "Postcode missing." }, 400);
        const key = request.headers.get("Idempotency-Key") || crypto.randomUUID();
        return upstream(env, "/lookups", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": key.slice(0, 64) },
          body: JSON.stringify(clean),
        });
      }

      // GET /api/lookups/{id}  (snapshot; the page polls every 5s+)
      let m = path.match(/^\/lookups\/([0-9a-f-]{36})$/i);
      if (m && request.method === "GET") {
        const h = {};
        const inm = request.headers.get("If-None-Match");
        if (inm) h["If-None-Match"] = inm;
        return upstream(env, `/lookups/${m[1]}`, { headers: h });
      }

      // GET /api/schedules/{token}  (repeat visits, no address involved)
      m = path.match(/^\/schedules\/([A-Za-z0-9_-]{4,80})$/);
      if (m && request.method === "GET") return upstream(env, `/schedules/${m[1]}?view=compact`);

      return json({ detail: "Not found." }, 404);
    } catch (err) {
      return json({ detail: "Something went wrong reaching the bin data. Try again in a minute." }, 502);
    }
  },
};

async function upstream(env, path, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set("X-Agent", env.AGENT_NAME || "merry-binmas");
  headers.set("Accept", "application/json");
  // Optional free token from hello@whenisbins.com: `wrangler secret put WHENISBINS_API_TOKEN`
  const token = env.WHENISBINS_API_TOKEN || env.WHENISBINS_TOKEN;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(API + path, { ...init, headers });
  const out = new Headers({ "Cache-Control": "private, no-store" });
  for (const h of PASS_HEADERS) { const v = res.headers.get(h); if (v) out.set(h, v); }
  return new Response(res.status === 304 ? null : res.body, { status: res.status, headers: out });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
