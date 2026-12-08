// DNA WEB Client Reviews QR: outreach engine (server side).
// Private: every call needs the x-outreach-token header that matches crq_settings.outreach_token.
// Nothing here sends email yet; "find" only lists local businesses from Google Places.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

async function setting(key: string): Promise<string | null> {
  const env = Deno.env.get(key.toUpperCase());
  if (env) return env;
  const { data } = await db.from("crq_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}

// Constant-time comparison so the token can't be guessed byte by byte.
function same(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const FIELDS = ["places.id", "places.displayName", "places.formattedAddress", "places.rating", "places.userRatingCount",
  "places.websiteUri", "places.nationalPhoneNumber", "places.primaryTypeDisplayName", "places.googleMapsUri",
  "places.businessStatus", "nextPageToken"].join(",");

async function find(body: any) {
  const query = String(body.query || "").trim().slice(0, 120);
  if (query.length < 3) return json({ error: "query is required, e.g. 'café in Aveiro'" }, 400);
  const pages = Math.min(Math.max(Number(body.pages) || 1, 1), 3);
  const key = await setting("google_maps_api_key");
  if (!key) return json({ error: "Google key missing" }, 500);
  const out: unknown[] = [];
  let token: string | undefined;
  for (let i = 0; i < pages; i++) {
    const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
      body: JSON.stringify({ textQuery: query, pageSize: 20, ...(token ? { pageToken: token } : {}), ...(body.lang ? { languageCode: String(body.lang).slice(0, 5) } : {}) }),
    });
    const d = await r.json();
    if (!r.ok) return json({ error: d?.error?.message || "Places error " + r.status }, 502);
    for (const p of d.places || []) {
      if (p.businessStatus && p.businessStatus !== "OPERATIONAL") continue;
      out.push({
        place_id: p.id, name: p.displayName?.text, type: p.primaryTypeDisplayName?.text, address: p.formattedAddress,
        rating: p.rating ?? null, reviews: p.userRatingCount ?? 0, website: p.websiteUri ?? null,
        phone: p.nationalPhoneNumber ?? null, maps: p.googleMapsUri,
      });
    }
    token = d.nextPageToken;
    if (!token) break;
    await new Promise(res => setTimeout(res, 1500));
  }
  return json({ query, count: out.length, places: out });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const expected = await setting("outreach_token");
  if (!same(req.headers.get("x-outreach-token") || "", expected || "")) return json({ error: "Not allowed." }, 403);
  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  switch (body.action) {
    case "find": return await find(body);
    default: return json({ error: "Unknown action." }, 400);
  }
});
