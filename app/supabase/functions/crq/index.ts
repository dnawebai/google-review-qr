// DNA WEB Client Reviews QR: one edge function, many actions.
// Deployed to the elp-ventures Supabase project with verify_jwt off; user tokens are checked here.
import { checkoutPlan } from "../_shared/checkout-plan.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Raw = { f: Record<string, any>; w: Record<string, any>; c: [string, number, number][] };

async function setting(key: string): Promise<string | null> {
  const env = Deno.env.get(key.toUpperCase());
  if (env) return env;
  const { data } = await db.from("crq_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}

async function hasUnlimitedAccess(userId: string | null | undefined) {
  return !!userId && (await setting(`unlimited_reports_${userId}`)) === "true";
}

async function isOutreach(req: Request) {
  const got = req.headers.get("x-outreach-token") || "";
  const want = (await setting("outreach_token")) || "";
  if (!got || !want || got.length !== want.length) return false;
  let d = 0;
  for (let i = 0; i < got.length; i++) d |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return d === 0;
}

async function userOf(req: Request) {
  const h = req.headers.get("authorization") || "";
  const token = h.replace(/^Bearer\s+/i, "");
  if (!token || token.split(".").length !== 3) return null;
  const { data } = await db.auth.getUser(token);
  return data?.user ?? null;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const slugify = (s: string) => norm(s).replace(/\s+/g, "-").slice(0, 48) || "business";

/* ---------- 1. read what the person pasted ---------- */
type Parsed = { text: string; name?: string; cid?: string; placeId?: string; lat?: number; lng?: number; url?: string };

async function expand(u: string): Promise<string> {
  let url = u;
  for (let i = 0; i < 6; i++) {
    const host = new URL(url).hostname;
    if (!/(^|\.)(goo\.gl|g\.co|share\.google|maps\.app\.goo\.gl|g\.page)$/.test(host)) break;
    const r = await fetch(url, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; DNAWEB-Audit/1.0)" } });
    const loc = r.headers.get("location");
    await r.body?.cancel();
    if (!loc) break;
    url = new URL(loc, url).toString();
  }
  return url;
}

async function parseInput(q: string): Promise<Parsed> {
  const text = q.trim().slice(0, 2000);
  const m = text.match(/https?:\/\/\S+/) || (/^(www\.)?(google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl)\//i.test(text) ? ["https://" + text] : null);
  if (!m) return { text };
  let url = m[0];
  try { url = await expand(url); } catch { /* keep the original */ }
  const out: Parsed = { text, url };
  let u: URL;
  try { u = new URL(url); } catch { return out; }
  const full = decodeURIComponent(u.pathname + u.search + u.hash);
  const place = u.pathname.match(/\/maps\/place\/([^/]+)/);
  if (place) out.name = decodeURIComponent(place[1].replace(/\+/g, " "));
  const q2 = u.searchParams.get("q") || u.searchParams.get("query");
  if (!out.name && q2 && !/^place_id:/.test(q2)) out.name = q2.replace(/\+/g, " ");
  const ftid = full.match(/!1s(0x[0-9a-f]+):(0x[0-9a-f]+)/i) || (u.searchParams.get("ftid") || "").match(/(0x[0-9a-f]+):(0x[0-9a-f]+)/i);
  if (ftid) out.cid = BigInt(ftid[2]).toString();
  const cid = u.searchParams.get("cid");
  if (cid && /^\d+$/.test(cid)) out.cid = cid;
  const pid = u.searchParams.get("query_place_id") || u.searchParams.get("place_id") || (q2 || "").replace(/^place_id:/, "");
  if (pid && /^ChIJ[\w-]{10,}$/.test(pid)) out.placeId = pid;
  const at = full.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || full.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (at) { out.lat = +at[1]; out.lng = +at[2]; }
  return out;
}

/* ---------- 2. cache ---------- */
async function fromCache(p: Parsed): Promise<{ key: string; name: string; data: Raw; fetched_at: string; source: string } | null> {
  const keys: string[] = [];
  if (p.placeId) keys.push(p.placeId);
  // An exact Google id (place id or cid) must never fall back to a name match: chains share names,
  // and a name hit would return another branch's numbers.
  const exact = !!(p.placeId || p.cid);
  const aliases = (exact ? [p.cid && "cid:" + p.cid] : [p.name && "name:" + norm(p.name), !p.url && "name:" + norm(p.text)]).filter(Boolean) as string[];
  if (aliases.length) {
    const { data } = await db.from("crq_alias").select("alias,place_id").in("alias", aliases);
    for (const a of aliases) { const hit = data?.find(d => d.alias === a); if (hit) keys.push(hit.place_id); }
  }
  for (const k of keys) {
    const { data } = await db.from("crq_cache").select("key,name,data,fetched_at,source").eq("key", k).maybeSingle();
    if (data && Date.now() - new Date(data.fetched_at).getTime() < 30 * 864e5) return data as any;
  }
  return null;
}

/* ---------- 3. Google Places (New) ---------- */
const PLACE_FIELDS = ["id", "displayName", "formattedAddress", "rating", "userRatingCount", "websiteUri", "nationalPhoneNumber",
  "regularOpeningHours", "primaryType", "primaryTypeDisplayName", "location", "googleMapsUri", "businessStatus"];

async function places(path: string, key: string, body: unknown, fields: string[]) {
  const r = await fetch("https://places.googleapis.com/v1/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": fields.map(f => "places." + f).join(",") },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Google Places: " + (j?.error?.message || r.status));
  return (j.places || []) as any[];
}

async function lookupGoogle(p: Parsed, key: string) {
  const textQuery = p.name || (p.url ? "" : p.text);
  let found: any = null;
  if (p.placeId) {
    const r = await fetch("https://places.googleapis.com/v1/places/" + p.placeId, { headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": PLACE_FIELDS.join(",") } });
    if (r.ok) found = await r.json();
  }
  if (!found) {
    if (!textQuery) throw new Error("That link does not name a business. Open the business on Google Maps and copy its link, or type the business name and city.");
    const body: any = { textQuery, maxResultCount: 8 };
    if (p.lat != null) body.locationBias = { circle: { center: { latitude: p.lat, longitude: p.lng }, radius: 3000 } };
    const list = await places("places:searchText", key, body, PLACE_FIELDS);
    found = (p.cid && list.find(x => String(x.googleMapsUri || "").includes("cid=" + p.cid))) || list[0];
  }
  if (!found) throw new Error("No Google Maps business found for that link or name.");
  const center = found.location;
  const nearby = found.primaryType && center
    ? await places("places:searchNearby", key, {
        includedPrimaryTypes: [found.primaryType], maxResultCount: 20, rankPreference: "POPULARITY",
        locationRestriction: { circle: { center, radius: 5000 } },
      }, ["id", "displayName", "rating", "userRatingCount"]).catch(() => [])
    : [];
  const cid = (String(found.googleMapsUri || "").match(/cid=(\d+)/) || [])[1] || p.cid;
  const f = {
    title: found.displayName?.text || textQuery, place_id: found.id, address: found.formattedAddress || "",
    rating: found.rating ?? null, reviews: found.userRatingCount ?? null, dist: null,
    type: found.primaryTypeDisplayName?.text || (found.primaryType || "business").replace(/_/g, " "),
    website: found.websiteUri || null, phone: !!found.nationalPhoneNumber, hours: !!found.regularOpeningHours,
    order_online: false, unclaimed: false, cid: cid || null, maps: found.googleMapsUri || null,
    closed: found.businessStatus && found.businessStatus !== "OPERATIONAL" ? found.businessStatus : null,
  };
  const c = nearby.filter(x => x.id !== found.id && x.rating != null)
    .map(x => [x.displayName?.text || "", x.rating, x.userRatingCount || 0] as [string, number, number]);
  return { f, c };
}

/* ---------- 3b. exact 1-5 star counts from the business's own Google Maps page ----------
   The Places API has no star histogram, so the scraper kit's stars service reads it from the place page
   (GET {STARS_URL}/api/v1/stars?place_id=). Nothing is estimated: the five counts must be whole numbers,
   add up to the review count on that same page, and agree with the Places review count (reviews arrive
   all day, so a small gap is allowed). Any failure leaves dist null and the report shows no breakdown. */
async function starBreakdown(placeId: string, placesCount: number | null): Promise<{ dist: number[]; reviews: number } | null> {
  const base = await setting("stars_url");
  if (!base || !placeId) return null;
  const apiKey = await setting("stars_api_key");
  try {
    const u = base.replace(/\/+$/, "") + "/api/v1/stars?place_id=" + encodeURIComponent(placeId) + "&lang=en";
    const r = await fetch(u, { headers: apiKey ? { "X-API-Key": apiKey } : {}, signal: AbortSignal.timeout(60000) });
    if (!r.ok) { console.warn("stars", placeId, r.status); return null; }
    const j = await r.json();
    if (j?.place_id !== placeId) return null;
    const s = j.stars || {};
    const counts = ["5", "4", "3", "2", "1"].map(k => s[k]);
    if (!counts.every(n => Number.isInteger(n) && n >= 0)) return null;
    const total = counts.reduce((a, n) => a + n, 0);
    if (total <= 0 || total !== j.review_count) return null;
    if (placesCount != null && Math.abs(total - placesCount) > Math.max(5, Math.round(placesCount * 0.02))) {
      console.warn("stars", placeId, "page count", total, "places count", placesCount);
      return null;
    }
    return { dist: counts, reviews: total };
  } catch (e) {
    console.warn("stars", placeId, (e as Error).message);
    return null;
  }
}

/* Puts exact counts on f (5-star first, as the report draws them). Returns true when it did. */
async function addStars(f: Record<string, any>): Promise<boolean> {
  if (f.dist) return false;
  const got = await starBreakdown(f.place_id, f.reviews ?? null);
  if (!got) return false;
  f.dist = got.dist;
  f.reviews_places = f.reviews ?? null;
  f.reviews = got.reviews;
  f.dist_source = "Google Maps place page";
  f.dist_at = new Date().toISOString();
  return true;
}

/* ---------- 4. website audit (10 checks) + Google PageSpeed ---------- */
async function auditSite(website: string | null, f: Record<string, any>) {
  if (!website) return { onpage: 1, shop: false, issues: ["no website on the Google profile"], status: 0 };
  const ctl = AbortSignal.timeout(12000);
  let html = "", status = 0, finalUrl = website;
  try {
    const r = await fetch(website, { signal: ctl, redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (compatible; DNAWEB-Audit/1.0; +https://dnaweb.ai)", "Accept": "text/html" } });
    status = r.status; finalUrl = r.url || website;
    html = (await r.text()).slice(0, 1_500_000);
  } catch { return { onpage: null, shop: false, issues: ["website did not respond"], status: 0 }; }
  const lower = html.toLowerCase();
  const tag = (re: RegExp) => (html.match(re) || [])[1]?.replace(/\s+/g, " ").trim() || "";
  const title = tag(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const desc = tag(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i) || tag(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i);
  const city = norm(String(f.address || "").split(",").slice(-3, -2)[0] || "");
  const words = norm(String(f.type || "")).split(" ").filter(w => w.length > 3 && !["store", "shop", "service", "services"].includes(w));
  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  const withAlt = imgs.filter(i => /\balt=["'][^"']+["']/i.test(i)).length;
  const td = norm(title + " " + desc);
  const checks: [string, boolean][] = [
    ["page title", title.length >= 10 && title.length <= 70],
    ["meta description", desc.length >= 50 && desc.length <= 170],
    ["H1 heading", /<h1\b/i.test(html)],
    ["business schema", /application\/ld\+json/i.test(html) && /(localbusiness|organization|store|restaurant|bakery|"@type")/i.test(lower)],
    ["city in title/description", !!city && td.includes(city)],
    ["category keyword", !words.length || words.some(w => td.includes(w) || norm(tag(/<h1[^>]*>([\s\S]*?)<\/h1>/i)).includes(w))],
    ["image alt text", !imgs.length || withAlt / imgs.length >= 0.8],
    ["canonical URL", /<link[^>]+rel=["']canonical["']/i.test(html)],
    ["mobile viewport", /<meta[^>]+name=["']viewport["']/i.test(html)],
    ["HTTPS", finalUrl.startsWith("https://")],
  ];
  const passed = checks.filter(c => c[1]).length;
  const onpage = passed >= 9 ? 5 : passed >= 7 ? 4 : passed >= 4 ? 3 : passed >= 2 ? 2 : 1;
  const shop = /(add to cart|add-to-cart|\/cart|checkout|order online|shop now|book now|\/shop\b|shopify|woocommerce|squarespace-commerce)/i.test(lower);
  // Keyword content: the five title/description/H1/city/category checks, kept apart so locked previews still score it.
  const KEYWORD_CHECKS = ["page title", "meta description", "H1 heading", "city in title/description", "category keyword"];
  const keyword = Math.max(1, 5 - checks.filter(c => KEYWORD_CHECKS.includes(c[0]) && !c[1]).length);
  return { onpage, keyword, shop, issues: checks.filter(c => !c[1]).map(c => c[0]), status };
}

async function pageSpeed(website: string | null, key: string | null) {
  if (!website) return null;
  try {
    const u = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?strategy=mobile&category=performance&url=" + encodeURIComponent(website) + (key ? "&key=" + key : "");
    const r = await fetch(u, { signal: AbortSignal.timeout(55000) });
    if (!r.ok) return null;
    const j = await r.json();
    const s = j?.lighthouseResult?.categories?.performance?.score;
    return typeof s === "number" ? Math.round(s * 100) : null;
  } catch { return null; }
}

/* ---------- 5. what a visitor sees before paying ---------- */
function brandOf(name: string) { return norm(name).split(" ").slice(0, 2).join(" "); }
function preview(name: string, raw: Raw): Raw {
  const brand = brandOf(name);
  const c = (raw.c || []).filter(([n]) => !norm(n).includes(brand));
  return {
    f: { ...raw.f },
    w: { ...raw.w, issues: (raw.w?.issues || []).map(() => "locked check") },
    c: c.map(([, r, k], i) => ["Competitor " + String.fromCharCode(65 + (i % 26)), r, k]),
  };
}
function publicReport(row: any, full: boolean) {
  const raw = row.data as Raw | null;
  return {
    id: row.id, name: row.name, status: row.status, error: row.error, slug: row.slug, accent: row.accent, logo: row.logo,
    plan: row.plan, paid: !!row.paid_at, pending: !!row.stripe_session && !row.paid_at && !full, setup_status: row.setup_status, created_at: row.created_at, full,
    data: raw ? (full ? { ...raw, c: (raw.c || []).filter(([n]) => !norm(n).includes(brandOf(row.name))) } : preview(row.name, raw)) : null,
  };
}

async function uniqueSlug(name: string) {
  const base = slugify(name);
  for (let i = 0; i < 6; i++) {
    const s = i === 0 ? base : base + "-" + crypto.randomUUID().slice(0, 4);
    const { data } = await db.from("crq_reports").select("id").eq("slug", s).maybeSingle();
    if (!data) return s;
  }
  return base + "-" + crypto.randomUUID().slice(0, 8);
}

/* ---------- actions ---------- */
async function analyze(req: Request, body: any) {
  const q = String(body.query || "").trim();
  if (q.length < 3) return json({ error: "Paste the Google Maps link of the business, or type its name and city." }, 400);
  // The outreach engine runs its own checks server to server; it proves itself with the outreach token.
  const outreach = await isOutreach(req);
  const ip = outreach ? "outreach" : (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  const user = await userOf(req);
  const unlimited = await hasUnlimitedAccess(user?.id);
  if (ip && !outreach && !unlimited) {
    const since = new Date(Date.now() - 3600e3).toISOString();
    const { count } = await db.from("crq_reports").select("id", { count: "exact", head: true }).eq("ip", ip).gte("created_at", since);
    if ((count || 0) >= 15) return json({ error: "Too many reports from this connection in the last hour. Try again later." }, 429);
  }
  const p = await parseInput(q);
  let hit = await fromCache(p);
  let status = "ready", error: string | null = null;
  if (!hit) {
    const key = await setting("google_maps_api_key");
    if (!key) {
      status = "queued";
      error = "Our analysts are preparing this report. It will appear in your dashboard shortly.";
    } else {
      try {
        const g = await lookupGoogle(p, key);
        const fetchedAt = new Date().toISOString();
        const [w, speed] = await Promise.all([auditSite(g.f.website, g.f), pageSpeed(g.f.website, key), addStars(g.f)]);
        const data: Raw = { f: g.f, w: { ...w, speed }, c: g.c };
        await db.from("crq_cache").upsert({ key: g.f.place_id, name: g.f.title, data, source: "google-places", fetched_at: fetchedAt });
        const al = [{ alias: "name:" + norm(g.f.title), place_id: g.f.place_id }];
        if (g.f.cid) al.push({ alias: "cid:" + g.f.cid, place_id: g.f.place_id });
        if (p.name && norm(p.name) !== norm(g.f.title)) al.push({ alias: "name:" + norm(p.name), place_id: g.f.place_id });
        await db.from("crq_alias").upsert(al);
        hit = { key: g.f.place_id, name: g.f.title, data, source: "google-places", fetched_at: fetchedAt };
      } catch (e) {
        return json({ error: (e as Error).message }, 422);
      }
    }
  }
  if (hit?.data?.f && !hit.data.f.dist && hit.data.f.place_id && await addStars(hit.data.f)) {  // older cached reports
    await db.from("crq_cache").update({ data: hit.data }).eq("key", hit.key);
  }
  const name = hit?.name || p.name || p.text.slice(0, 80);
  // Cache hits keep the original provider fetch time. Imported snapshots may have a different provenance.
  const snapshot = hit?.source === "google-places" ? {
    ...hit.data, f: { ...hit.data.f, verified_at: hit.fetched_at },
  } : hit?.data ?? null;
  const row = {
    query: q, name, place_id: hit?.key ?? null, data: snapshot, status, error, ip,
    user_id: user?.id ?? null, email: user?.email ?? null, slug: await uniqueSlug(name),
  };
  const { data, error: e } = await db.from("crq_reports").insert(row).select("*").single();
  if (e) return json({ error: e.message }, 500);
  return json(publicReport(data, unlimited));
}

async function loadOwned(req: Request, id: string) {
  const { data: row } = await db.from("crq_reports").select("*").eq("id", id).maybeSingle();
  if (!row) return { row: null, user: null, owner: false };
  const user = await userOf(req);
  const admin = user && ((await setting("admin_emails")) || "").split(",").map(s => s.trim().toLowerCase()).includes((user.email || "").toLowerCase());
  const owner = !!user && (row.user_id === user.id || !!admin);
  return { row, user, owner, admin: !!admin };
}

async function report(req: Request, body: any) {
  const { row, owner } = await loadOwned(req, String(body.id || ""));
  if (!row) return json({ error: "Report not found." }, 404);
  return json(publicReport(row, owner && (!!row.paid_at || await hasUnlimitedAccess(row.user_id))));
}

async function claim(req: Request, body: any) {
  const user = await userOf(req);
  if (!user) return json({ error: "Please log in." }, 401);
  const { data: row } = await db.from("crq_reports").select("id,user_id").eq("id", String(body.id || "")).maybeSingle();
  if (!row) return json({ error: "Report not found." }, 404);
  if (row.user_id && row.user_id !== user.id) return json({ error: "This report belongs to another account." }, 403);
  if (!row.user_id) {
    const { data: claimed, error } = await db.from("crq_reports").update({ user_id: user.id, email: user.email })
      .eq("id", row.id).is("user_id", null).select("id").maybeSingle();
    if (error || !claimed) return json({ error: "Report ownership changed. Please reload." }, 409);
  }
  return json({ ok: true });
}

async function brand(req: Request, body: any) {
  const { row, user, owner } = await loadOwned(req, String(body.id || ""));
  if (!row) return json({ error: "Report not found." }, 404);
  if (row.user_id && !owner) return json({ error: "Please log in to the account that owns this report." }, 403);
  const patch: Record<string, unknown> = {};
  // Sign colours are fixed by design; only the logo is the client's.
  if (body.logo === null) patch.logo = null;
  else if (typeof body.logo === "string") {
    if (body.logo.length > 550_000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(body.logo)) return json({ error: "Logo must be a PNG, JPG or WebP under 400 KB." }, 400);
    patch.logo = body.logo;
  }
  const full = owner && (!!row.paid_at || await hasUnlimitedAccess(row.user_id));
  if (typeof body.slug === "string" && full) {
    const s = slugify(body.slug);
    const { data: taken } = await db.from("crq_reports").select("id").eq("slug", s).neq("id", row.id).maybeSingle();
    if (taken) return json({ error: "That page address is taken." }, 409);
    patch.slug = s;
  }
  if (user && !row.user_id) { patch.user_id = user.id; patch.email = user.email; }
  const { data } = await db.from("crq_reports").update(patch).eq("id", row.id).select("*").single();
  return json(publicReport(data, (owner && !!data.paid_at) || full ||
    (!row.user_id && !!user && data.user_id === user.id && await hasUnlimitedAccess(user.id))));
}

async function page(body: any) {
  const slug = String(body.slug || "");
  const { data: row } = await db.from("crq_reports").select("name,place_id,accent,logo,paid_at,data,user_id").eq("slug", slug).maybeSingle();
  if (!row || !row.place_id) return json({ error: "Page not found." }, 404);
  return json({
    name: row.data?.f?.title || row.name, placeId: row.place_id, accent: row.accent, logo: row.logo, live: !!row.paid_at || await hasUnlimitedAccess(row.user_id),
    review: "https://search.google.com/local/writereview?placeid=" + encodeURIComponent(row.place_id),
  });
}

async function mine(req: Request, body: any) {
  const user = await userOf(req);
  if (!user) return json({ error: "Please log in." }, 401);
  const admin = ((await setting("admin_emails")) || "").split(",").map(s => s.trim().toLowerCase()).includes((user.email || "").toLowerCase());
  let q = db.from("crq_reports").select("id,name,status,slug,plan,paid_at,setup_status,created_at,email,stripe_session").order("created_at", { ascending: false }).limit(100);
  if (!admin || !(body.all === true || body.all === "1")) q = q.eq("user_id", user.id);
  const { data } = await q;
  return json({ admin, reports: data || [] });
}

/* ---------- back office: everything an admin needs on one screen ---------- */
const PRICE: Record<string, number> = { report: 49, kit: 197 };
async function adminOverview(req: Request) {
  const user = await userOf(req);
  if (!user) return json({ error: "Please log in." }, 401);
  const admins = ((await setting("admin_emails")) || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!admins.includes((user.email || "").toLowerCase())) return json({ error: "This screen is for DNA WEB staff only." }, 403);
  const cols = "id,created_at,name,query,status,slug,plan,paid_at,setup_status,email,user_id,stripe_session";
  const [reports, paid, leads, outreach, users] = await Promise.all([
    db.from("crq_reports").select(cols).order("created_at", { ascending: false }).limit(300),
    db.from("crq_reports").select(cols).not("paid_at", "is", null).order("paid_at", { ascending: false }).limit(500),
    db.from("crq_leads").select("id,created_at,email,service,note,report_id").order("created_at", { ascending: false }).limit(200),
    db.from("crq_outreach").select("status"),
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  const paidRows = paid.data || [];
  const week = Date.now() - 7 * 864e5;
  const count = (rows: any[], f: (x: any) => boolean) => rows.filter(f).length;
  const allReports = reports.data || [];
  const names = new Map(allReports.map(r => [r.id, r.name]));
  const outreachBy: Record<string, number> = {};
  for (const o of outreach.data || []) outreachBy[o.status] = (outreachBy[o.status] || 0) + 1;
  const userList = users.data?.users || [];
  return json({
    totals: {
      checks: allReports.length,
      checks7: count(allReports, r => Date.parse(r.created_at) > week),
      accounts: userList.length,
      accounts7: count(userList, u => Date.parse(u.created_at) > week),
      ordersReport: count(paidRows, r => r.plan === "report"),
      ordersKit: count(paidRows, r => r.plan === "kit"),
      revenue: paidRows.reduce((s, r) => s + (PRICE[r.plan] || 0), 0),
      pendingCheckout: count(allReports, r => !!r.stripe_session && !r.paid_at),
      setupsOpen: count(paidRows, r => r.plan === "kit" && r.setup_status !== "done"),
      leads: (leads.data || []).length,
    },
    outreach: outreachBy,
    orders: paidRows,
    reports: allReports,
    leads: (leads.data || []).map(l => ({ ...l, report_name: l.report_id ? names.get(l.report_id) || null : null })),
  });
}

async function checkout(req: Request, body: any) {
  const user = await userOf(req);
  if (!user) return json({ error: "Please log in." }, 401);
  if (body.plan === "protect") return json({ error: "Protect uses subscription checkout." }, 409);
  const audit = body.plan === "report" || body.plan === "audit";
  if (!audit && body.plan !== "grow" && body.plan !== "kit") return json({ error: "Choose a checkout plan." }, 400);
  const linkKey = audit ? "stripe_link_report" : "stripe_link_grow";
  const [link, linkId, otherLinkId] = await Promise.all([
    setting(linkKey), setting(linkKey + "_id"), setting(audit ? "stripe_link_grow_id" : "stripe_link_report_id"),
  ]);
  if (!link || !linkId || linkId === otherLinkId || new URL(link).origin !== "https://buy.stripe.com")
    return json({ error: "Payments are not configured yet." }, 503);
  const { data: row } = await db.from("crq_reports").select("id,user_id,status,paid_at").eq("id", String(body.id || "")).maybeSingle();
  if (!row) return json({ error: "Report not found." }, 404);
  if (row.user_id && row.user_id !== user.id) return json({ error: "This report belongs to another account." }, 403);
  if (row.paid_at || row.status !== "ready" || await hasUnlimitedAccess(user.id)) return json({ error: "This report is not available for checkout." }, 409);
  if (!row.user_id) {
    const { data: claimed, error } = await db.from("crq_reports").update({ user_id: user.id, email: user.email })
      .eq("id", row.id).is("user_id", null).select("id").maybeSingle();
    if (error) return json({ error: "Checkout is temporarily unavailable." }, 503);
    if (!claimed) return json({ error: "Report ownership changed. Please reload." }, 409);
  }
  const u = new URL(link);
  u.searchParams.set("client_reference_id", row.id);
  if (user.email) u.searchParams.set("prefilled_email", user.email);
  return json({ url: u.toString() });
}

// After Stripe redirects back with ?paid={CHECKOUT_SESSION_ID}. If a Stripe secret key is configured the session
// is verified right here; otherwise the webhook (crq-stripe) or an admin confirms it.
async function confirm(req: Request, body: any) {
  const session = String(body.session || "");
  const { row, owner } = await loadOwned(req, String(body.id || ""));
  if (!row || !owner) return json({ error: "Not allowed." }, 403);
  if (row.paid_at) return json(publicReport(row, true));
  if (!/^cs_(live|test)_[A-Za-z0-9]+$/.test(session)) return json({ error: "Invalid payment reference." }, 400);
  const sk = await setting("stripe_secret_key");
  if (sk) {
    const r = await fetch("https://api.stripe.com/v1/checkout/sessions/" + session, { headers: { Authorization: "Bearer " + sk } });
    const s = await r.json().catch(() => ({}));
    if (r.ok && s.id === session && s.client_reference_id === row.id) {
      const plan = await checkoutPlan(s, setting);
      if (plan) {
        const { data, error } = await db.from("crq_reports").update({
          paid_at: new Date().toISOString(), stripe_session: session, plan,
          email: row.email || s.customer_details?.email, ...(plan === "kit" ? { setup_status: "requested" } : {}),
        }).eq("id", row.id).is("paid_at", null).select("*").maybeSingle();
        if (error) return json({ error: "Payment confirmation is temporarily unavailable." }, 503);
        if (data) return json(publicReport(data, true));
        const { row: updated } = await loadOwned(req, row.id);
        if (updated?.paid_at) return json(publicReport(updated, true));
      }
    }
  }
  if (!row.stripe_session) await db.from("crq_reports").update({ stripe_session: session }).eq("id", row.id).is("stripe_session", null).is("paid_at", null);
  return json({ ...publicReport({ ...row, stripe_session: session }, false), pending: true });
}

async function markPaid(req: Request, body: any) {
  const { row, admin } = await loadOwned(req, String(body.id || ""));
  if (!row || !admin) return json({ error: "Not allowed." }, 403);
  const plan = body.plan === "report" ? "report" : "kit";
  await db.from("crq_reports").update({ paid_at: new Date().toISOString(), plan, ...(plan === "kit" ? { setup_status: "requested" } : {}) }).eq("id", row.id);
  return json({ ok: true });
}

const LEAD_INBOX = "edgar@dnaweb.ai";
const escHtml = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
async function lead(req: Request, body: any) {
  const user = await userOf(req);
  const service = String(body.service || "").slice(0, 80);
  if (!service) return json({ error: "Missing service." }, 400);
  if (!(await allowed("lead-ip:" + ipOf(req), 20, 3600))) return json({ error: "Too many requests. Please try again in an hour." }, 429);
  // The address typed in the form is the one to answer; the account email is only a fallback.
  const typed = String(body.email || "").trim().toLowerCase().slice(0, 200);
  const email = EMAIL_RE.test(typed) ? typed : user?.email || null;
  const note = String(body.note || "").slice(0, 1000) || null;
  const reportId = body.id || null;
  const { error } = await db.from("crq_leads").insert({ report_id: reportId, user_id: user?.id ?? null, email, service, note });
  if (error) return json({ error: "Your request could not be saved. Please try again." }, 502);
  // Every request is also emailed to the team inbox. A mail failure never loses the request: it is already stored.
  try {
    const inbox = (await setting("lead_inbox")) || LEAD_INBOX;
    const lines = [["Request", service], ["Email", email || "not given"], ["Signed in as", user?.email || "not signed in"], ["Report", reportId || "none"], ["Message", note || ""]];
    await sendMail(inbox, "New DNA WEB request: " + service,
      "<table>" + lines.map(([k, v]) => `<tr><th align="left" valign="top">${escHtml(k)}</th><td style="white-space:pre-wrap">${escHtml(String(v))}</td></tr>`).join("") + "</table>",
      lines.map(([k, v]) => k + ": " + v).join("\n"), email || undefined);
  } catch (e) { console.error("lead mail", e instanceof Error ? e.message : e); }
  return json({ ok: true });
}

async function setup(req: Request, body: any) {
  const { row, owner, admin } = await loadOwned(req, String(body.id || ""));
  if (!row || !owner) return json({ error: "Not allowed." }, 403);
  const next = String(body.setup_status || "");
  const allowed = admin ? ["not_started", "requested", "in_progress", "done"] : ["requested"];
  if (!allowed.includes(next) || (!admin && !row.paid_at)) return json({ error: "Not allowed." }, 403);
  await db.from("crq_reports").update({ setup_status: next }).eq("id", row.id);
  return json({ ok: true });
}

/* ---------- logo: find the business's own logo on its website ---------- */
async function fetchCapped(url: string, max: number, accept: string) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (compatible; DNAWEB-Audit/1.0)", Accept: accept } });
    if (!r.ok || !r.body) return null;
    const reader = r.body.getReader(); const parts: Uint8Array[] = []; let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > max) { await reader.cancel(); return null; } parts.push(value); }
    const buf = new Uint8Array(n); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    return { buf, type: (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase(), url: r.url };
  } catch { return null; } finally { clearTimeout(t); }
}
const attr = (tag: string, name: string) => (tag.match(new RegExp("\\s" + name + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i")) || []).slice(2).find(Boolean) || "";
function logoCandidates(html: string, base: string) {
  const out: { url: string; why: string }[] = [];
  const add = (u: string, why: string) => { try { const x = new URL(u.replace(/&amp;/g, "&"), base); if (/^https?:$/.test(x.protocol)) out.push({ url: x.href, why }); } catch { /* bad url */ } };
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    const l = m[1].match(/"logo"\s*:\s*(?:"([^"]+)"|\{[^}]*?"(?:url|contentUrl)"\s*:\s*"([^"]+)")/);
    if (l) add(l[1] || l[2], "schema.org logo");
  }
  const header = (html.match(/<header[\s\S]*?<\/header>/i) || [""])[0];
  for (const src of [header, html]) {
    for (const m of src.matchAll(/<img\b[^>]*>/gi)) {
      const tag = m[0]; const hay = (attr(tag, "class") + " " + attr(tag, "id") + " " + attr(tag, "alt") + " " + attr(tag, "src")).toLowerCase();
      const u = attr(tag, "src") || attr(tag, "data-src") || (attr(tag, "srcset").split(",").pop() || "").trim().split(/\s+/)[0];
      if (u && !u.startsWith("data:") && /logo/.test(hay)) { add(u, "logo image"); break; }
    }
  }
  const og = html.match(/<meta[^>]+property=["']og:logo["'][^>]*>/i); if (og) add(attr(og[0], "content"), "og:logo");
  for (const m of html.matchAll(/<link\b[^>]*rel=["'][^"']*apple-touch-icon[^"']*["'][^>]*>/gi)) { add(attr(m[0], "href"), "app icon"); break; }
  add("/apple-touch-icon.png", "app icon");
  const seen = new Set<string>(); return out.filter(c => !seen.has(c.url) && seen.add(c.url));
}
const b64 = (u8: Uint8Array) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };

// Returns the business's logo as a data URI for the browser to trim and fit; nothing is saved here.
async function logoFind(req: Request, body: any) {
  if (!(await allowed("logo:" + ipOf(req), 20, 600))) return json({ error: "Too many requests." }, 429);
  const { data: row } = await db.from("crq_reports").select("data").eq("id", String(body.id || "")).maybeSingle();
  const site = row?.data?.f?.website;
  if (!site || !/^https?:\/\//i.test(site)) return json({ logo: null });
  const doc = await fetchCapped(site, 2_000_000, "text/html");
  if (!doc || !/html/.test(doc.type)) return json({ logo: null });
  const html = new TextDecoder().decode(doc.buf);
  for (const c of logoCandidates(html, doc.url).slice(0, 5)) {
    const img = await fetchCapped(c.url, 1_500_000, "image/svg+xml,image/png,image/webp,image/jpeg,image/*");
    if (!img) continue;
    const svg = img.type === "image/svg+xml" || (/\.svg(\?|$)/i.test(c.url) && /<svg/i.test(new TextDecoder().decode(img.buf.subarray(0, 2000))));
    const type = svg ? "image/svg+xml" : img.type;
    if (!/^image\/(svg\+xml|png|jpeg|webp|gif)$/.test(type) || img.buf.length < 200) continue;
    return json({ logo: "data:" + type + ";base64," + b64(img.buf), source: c.why, from: new URL(doc.url).hostname });
  }
  return json({ logo: null });
}

/* ---------- accounts: identifier-first login, password reset ---------- */
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
async function allowed(key: string, max: number, seconds: number) {
  const { data, error } = await db.rpc("crq_hit", { p_key: key, max_hits: max, seconds });
  return !error && data === true;
}

// Tells the login dialog whether to ask for a password or to create the account.
async function emailStatus(req: Request, body: any) {
  const email = String(body.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ error: "Enter a valid email address." }, 400);
  if (!(await allowed("status:" + ipOf(req), 30, 600))) return json({ error: "Too many attempts. Please wait a few minutes." }, 429);
  const { data, error } = await db.rpc("crq_email_exists", { p_email: email });
  if (error) throw error;
  return json({ exists: data === true });
}

const mailPage = (title: string, intro: string, cta: string, href: string, outro: string) => `<!doctype html><html><body style="margin:0;background:#f6f8fb;font:16px/1.5 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f1b2d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #e3e8ef;border-radius:16px">
<tr><td style="padding:28px 32px 8px"><b style="font-size:18px">DNA WEB</b><br><span style="color:#52627a;font-size:13px">Client Reviews QR</span></td></tr>
<tr><td style="padding:8px 32px 0"><h1 style="font-size:22px;margin:12px 0">${title}</h1><p style="margin:0 0 20px;color:#334155">${intro}</p>
<a href="${href}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;font-weight:600;border-radius:10px;padding:12px 22px">${cta}</a>
<p style="margin:20px 0 0;color:#52627a;font-size:13px">${outro}</p>
<p style="margin:16px 0 28px;color:#94a3b8;font-size:12px;word-break:break-all">If the button does not work, paste this link into your browser:<br>${href}</p></td></tr>
</table><p style="color:#94a3b8;font-size:12px;margin:16px 0 0">DNA WEB · Client Reviews QR · Questions? <a href="mailto:info@dnaweb.ai" style="color:#94a3b8">info@dnaweb.ai</a></p></td></tr></table></body></html>`;

async function sendMail(to: string, subject: string, html: string, text: string, replyToOverride?: string) {
  const key = await setting("resend_api_key");
  const from = (await setting("mail_from")) || "DNA WEB <onboarding@resend.dev>";
  const replyTo = replyToOverride || (await setting("reply_to")) || "info@dnaweb.ai";
  if (!key) throw new Error("Email is not configured.");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], reply_to: replyTo, subject, html, text }),
  });
  if (!r.ok) throw new Error("Email provider error " + r.status + ": " + (await r.text()).slice(0, 200));
}

// Always answers the same way, so it never reveals whether an account exists.
async function forgot(req: Request, body: any) {
  const email = String(body.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ error: "Enter a valid email address." }, 400);
  if (!(await allowed("forgot-ip:" + ipOf(req), 10, 3600)) || !(await allowed("forgot:" + email, 3, 3600)))
    return json({ error: "Too many reset requests. Please try again in an hour." }, 429);
  const { data: exists } = await db.rpc("crq_email_exists", { p_email: email });
  if (exists === true) {
    const { data, error } = await db.auth.admin.generateLink({ type: "recovery", email });
    if (error || !data?.properties?.hashed_token) throw error || new Error("No recovery token");
    const site = (await setting("site_url")) || "https://dnaweb-client-reviews-qr.vercel.app";
    const href = site + "/#reset=" + encodeURIComponent(data.properties.hashed_token);
    await sendMail(email, "Reset your DNA WEB password",
      mailPage("Reset your password", "We received a request to reset the password for your DNA WEB account (" + email + "). Choose a new one with the button below.", "Choose a new password", href,
        "This link works once and expires in 1 hour. If you did not ask for it, you can ignore this email: your password stays the same."),
      "Reset your DNA WEB password: " + href + "\n\nThis link works once and expires in 1 hour. If you did not ask for it, ignore this email.");
  }
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = new URL(req.url);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : Object.fromEntries(url.searchParams);
    const action = body.action || url.searchParams.get("action");
    switch (action) {
      case "analyze": return await analyze(req, body);
      case "report": return await report(req, body);
      case "claim": return await claim(req, body);
      case "brand": return await brand(req, body);
      case "page": return await page(body);
      case "mine": return await mine(req, body);
      case "admin": return await adminOverview(req);
      case "checkout": return await checkout(req, body);
      case "confirm": return await confirm(req, body);
      case "markpaid": return await markPaid(req, body);
      case "lead": return await lead(req, body);
      case "setup": return await setup(req, body);
      case "email_status": return await emailStatus(req, body);
      case "forgot": return await forgot(req, body);
      case "logo_find": return await logoFind(req, body);
      case "ping": return json({ ok: true, google: !!(await setting("google_maps_api_key")), payments: !!(await setting("stripe_link_kit")) });
      default: return json({ error: "Unknown action." }, 400);
    }
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});

