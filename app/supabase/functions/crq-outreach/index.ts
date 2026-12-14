// DNA WEB Client Reviews QR: outreach engine (server side).
// Private actions need the x-outreach-token header that matches crq_settings.outreach_token.
// The one public action is unsubscribe, which needs the random token printed in each email.
//
// Safety rules built in here, not left to whoever runs it:
//  - nothing is sent unless a person approved that exact draft;
//  - at most outreach_daily_cap emails a day (never more than 50);
//  - no send without a real postal address (US CAN-SPAM) and a working unsubscribe link;
//  - every address and domain on the do-not-contact list is skipped forever;
//  - one email per business, ever; chains and big brands are skipped;
//  - in the EU only generic business addresses (info@, hello@...) are used, never a named person.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const db = createClient(SB_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const ORIGINS = ["https://dnaweb.ai", "https://www.dnaweb.ai", "https://dnaweb-client-reviews-qr.vercel.app"];
const SELF = SB_URL + "/functions/v1/crq-outreach";
const APP = "https://dnaweb.ai/reviews/qr";
const HARD_CAP = 50;

function cors(req: Request) {
  const o = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "content-type, x-outreach-token",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
let CORS: Record<string, string> = {};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

async function setting(key: string): Promise<string | null> {
  const env = Deno.env.get(key.toUpperCase());
  if (env) return env;
  const { data } = await db.from("crq_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}

// Constant-time comparison so a token can't be guessed byte by byte.
function same(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// Google sometimes returns names with HTML entities ("Farm &amp; Table").
const deEntity = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');
const randomToken =() => Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, "0")).join("");

/* ---------- 1. find local businesses on Google Maps ---------- */
const FIELDS = ["places.id", "places.displayName", "places.formattedAddress", "places.rating", "places.userRatingCount",
  "places.websiteUri", "places.nationalPhoneNumber", "places.primaryTypeDisplayName", "places.googleMapsUri",
  "places.businessStatus", "places.addressComponents", "nextPageToken"].join(",");

type Place = { place_id: string; name: string; type: string; address: string; country: string; rating: number | null;
  reviews: number; website: string | null; phone: string | null; maps: string };

async function search(query: string, pages: number, lang?: string): Promise<Place[]> {
  const key = await setting("google_maps_api_key");
  if (!key) throw new Error("Google key missing");
  const out: Place[] = [];
  let token: string | undefined;
  for (let i = 0; i < pages; i++) {
    const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
      body: JSON.stringify({ textQuery: query, pageSize: 20, ...(token ? { pageToken: token } : {}), ...(lang ? { languageCode: String(lang).slice(0, 5) } : {}) }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d?.error?.message || "Places error " + r.status);
    for (const p of d.places || []) {
      if (p.businessStatus && p.businessStatus !== "OPERATIONAL") continue;
      const country = (p.addressComponents || []).find((c: any) => (c.types || []).includes("country"))?.shortText || "";
      out.push({
        place_id: p.id, name: deEntity(p.displayName?.text || ""), type: p.primaryTypeDisplayName?.text || "", address: p.formattedAddress || "",
        country, rating: p.rating ?? null, reviews: p.userRatingCount ?? 0, website: p.websiteUri ?? null,
        phone: p.nationalPhoneNumber ?? null, maps: p.googleMapsUri,
      });
    }
    token = d.nextPageToken;
    if (!token) break;
    await new Promise(res => setTimeout(res, 1500));
  }
  return out;
}

async function find(body: any) {
  const query = String(body.query || "").trim().slice(0, 120);
  if (query.length < 3) return json({ error: "query is required, e.g. 'café in Aveiro'" }, 400);
  const places = await search(query, Math.min(Math.max(Number(body.pages) || 1, 1), 3), body.lang);
  return json({ query, count: places.length, places });
}

/* ---------- 2. find the business's own email on its website ---------- */
const EU = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE GB IS NO LI CH".split(" "));
const GENERIC = /^(info|hello|hi|hey|ola|contact|contacto|contato|kontakt|contactus|office|admin|team|mail|email|enquiries|enquiry|inquiries|inquiry|bookings?|reservations?|reservas|reserve|events?|catering|orders?|sales|shop|store|eat|coffee|cafe|bakery|general|geral|studio|salon|clinic|reception|frontdesk|bonjour|hallo|hola|support|care|service|guests?|feedback)[0-9._-]*$/i;
const BAD = /\.(png|jpe?g|gif|svg|webp|css|js)$|@(sentry|wixpress|example|domain|email|yourdomain|godaddy|squarespace|shopify)\b|^(no-?reply|donotreply|postmaster|abuse|privacy|legal|webmaster|dpo|gdpr)@/i;

async function page(url: string) {
  try {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; DNAWEB-Audit/1.0; +https://dnaweb.ai)", "Accept": "text/html" } });
    if (!r.ok || !(r.headers.get("content-type") || "").includes("html")) return "";
    return (await r.text()).slice(0, 800_000);
  } catch { return ""; }
}

async function emailOf(website: string, country: string): Promise<{ email: string | null; why: string }> {
  let base: URL;
  try { base = new URL(website); } catch { return { email: null, why: "website link is broken" }; }
  const host = base.hostname.replace(/^www\./, "");
  const found = new Map<string, number>();
  for (const p of ["/", "/contact", "/contact-us", "/contacts", "/about", "/contacto", "/contactos"]) {
    const html = await page(new URL(p, base).toString());
    if (!html) continue;
    const text = html.replace(/&#64;|&commat;|\[at\]|\(at\)/gi, "@");
    for (const m of text.matchAll(/[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}/gi)) {
      const e = m[0].toLowerCase();
      if (BAD.test(e)) continue;
      const [local, domain] = e.split("@");
      let score = 1;
      if (domain === host || domain.endsWith("." + host) || host.endsWith("." + domain)) score += 4;
      if (GENERIC.test(local)) score += 2;
      found.set(e, Math.max(found.get(e) || 0, score));
    }
    if ([...found.values()].some(s => s >= 7)) break; // a generic address on their own domain: good enough
  }
  const list = [...found.entries()].sort((a, b) => b[1] - a[1]);
  if (!list.length) return { email: null, why: "no email on the website" };
  if (EU.has(country)) {
    const generic = list.find(([e]) => GENERIC.test(e.split("@")[0]));
    return generic ? { email: generic[0], why: "" } : { email: null, why: "only personal addresses (EU law: not used)" };
  }
  return { email: list[0][0], why: "" };
}

/* ---------- 3. the free check and the draft ---------- */
type Check = { id: string; status?: string; data: { f: any; c: [string, number, number][]; w?: any } };

async function freeCheck(p: Place): Promise<Check> {
  const query = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.name) + "&query_place_id=" + encodeURIComponent(p.place_id);
  const r = await fetch(SB_URL + "/functions/v1/crq", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-outreach-token": (await setting("outreach_token")) || "" },
    body: JSON.stringify({ action: "analyze", query }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.id || !d.data) throw new Error(d.error || "free check failed " + r.status);
  return d as Check;
}

// Proposal evidence is the report snapshot, not the preliminary place search.
const PROPOSAL_CATALOG = "dnaweb-reviews-2026-12-10";
const validScore = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 1 && x <= 5;
const validCount = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const safeName = (x: unknown) => typeof x === "string" && x.trim() === x && x.length > 0 && x.length <= 160 && !/[\p{C}<>"@]|:\/\//u.test(x);
function proposalFinding(p: Place, check: Check, now = Date.now()) {
  const f = check?.data?.f;
  const at = typeof f?.verified_at === "string" ? Date.parse(f.verified_at) : NaN;
  if (!f || check.status !== "ready" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(check.id) ||
      f.place_id !== p.place_id || !safeName(f.title) || f.closed ||
      !Number.isFinite(at) || at > now || now - at > 30 * 864e5 ||
      !validScore(f.rating) || !validCount(f.reviews) || f.reviews === 0) return null;
  const peers = (Array.isArray(check.data.c) ? check.data.c : []).filter(row =>
    Array.isArray(row) && validScore(row[1]) && validCount(row[2]) && row[2] >= 15);
  const counts = peers.map(row => row[2]).sort((a,b) => a-b);
  const mid = counts.length >> 1;
  const median = counts.length ? (counts.length % 2 ? counts[mid] : (counts[mid-1] + counts[mid])/2) : null;
  const more = peers.filter(row => row[2] > f.reviews).length;
  const higher = peers.filter(row => row[1] > f.rating + .19).length;
  const reviewGap = f.rating < 4.3 ||
    (peers.length >= 3 && ((median !== null && f.reviews < median * .65) || higher >= Math.ceil(peers.length / 2)));
  return { name: f.title as string, rating: f.rating as number, reviews: f.reviews as number,
    date: new Date(at).toISOString().slice(0,10), more, peerCount: peers.length,
    // Audit is no longer sold on its own (owner decision 2026-12-14): every proposal offers Grow.
    plan: "grow" as const, reviewGap };
}
const TERMS_URL = "https://dnaweb.ai/reviews/qr/terms";
const REFUNDS_URL = "https://dnaweb.ai/reviews/qr/refunds";
const legalFooter = (lang: string) => lang === "pt" ? `Termos de serviço: ${TERMS_URL}\nPolítica de reembolso: ${REFUNDS_URL}` : `Terms of service: ${TERMS_URL}\nRefund policy: ${REFUNDS_URL}`;
const legacyRefundOffer = /money back within 7 days|devolvemos o dinheiro em 7 dias|7[- ]day (?:money[- ]back|refund)/i;
function hasPolicyFooter(text: string) {
  const boundary = text.lastIndexOf("\n\n--\n");
  if (boundary < 0) return false;
  const footer = text.slice(boundary);
  return footer.includes(TERMS_URL) && footer.includes(REFUNDS_URL);
}

function compose(p: Place, check: Check, address: string, unsub: string, lang: string, now = Date.now()) {
  const v = proposalFinding(p, check, now);
  if (!v || v.more < 3) return null;
  const report = APP + "/?r=" + check.id;
  const grow = true;
  const label = "Grow";
  const price = "US$49";
  // Public evidence cannot establish fraud or a request for monitoring. Protect
  // is not selected by this legacy discovery flow. No automatic send authority.
  const offer = lang === "pt"
    ? (grow ? "O Grow inclui a auditoria completa, um sinal QR personalizado, uma página de avaliações e a configuração de um Perfil de Empresa no Google para uma localização. A configuração requer autorização do proprietário."
            : "O Audit inclui a auditoria completa, a comparação com outros negócios e um plano de ação prioritário. Não inclui a implementação de alterações no site.")
    : (grow ? "Grow includes the full audit, a branded QR review sign, a hosted review page and Google Business Profile setup for one location. Setup requires owner authorization."
            : "Audit includes the full audit, competitor comparison and a prioritized action plan. Website implementation is not included.");
  if (lang === "pt") return {
    subject: v.name + ": recomendação DNA WEB " + label,
    text: `Olá, equipa ${v.name},

Recomendamos o plano DNA WEB ${label} (${price}, pagamento único), com base na análise de ${v.date}.

A ficha Google apresentava ${v.rating.toFixed(1).replace(".", ",")}/5 e ${v.reviews} avaliações. ${v.more} dos ${v.peerCount} negócios comparáveis da análise tinham mais avaliações. Esta comparação não representa a posição nos resultados de pesquisa.

${offer} Incentive todos os clientes a partilhar uma experiência autêntica, independentemente da avaliação.

Consulte a pré-visualização gratuita e os planos e preços atuais:
${report}

Os resultados e a remoção de avaliações não são garantidos.

Com os melhores cumprimentos,
A equipa DNA WEB
info@dnaweb.ai · dnaweb.ai/reviews/qr

--
DNA WEB · ${address}
Para deixar de receber mensagens: ${unsub}
${legalFooter("pt")}`,
    finding: v,
  };
  return {
    subject: v.name + ": DNA WEB " + label + " recommendation",
    text: `Hello ${v.name} team,

We recommend DNA WEB ${label} (${price} one-time) based on your business audit snapshot dated ${v.date}.

The Google listing recorded ${v.rating.toFixed(1)}/5 and ${v.reviews} reviews. ${v.more} of ${v.peerCount} comparable listings in the audit had more reviews. This is a comparison, not a search ranking.

${offer} Invite every customer to share honest feedback, regardless of rating.

View the free preview and current services and prices:
${report}

Results and review removal are not guaranteed.

Best regards,
The DNA WEB team
info@dnaweb.ai · dnaweb.ai/reviews/qr

--
DNA WEB · ${address}
To stop receiving messages: ${unsub}
${legalFooter("en")}`,
    finding: v,
  };
}

const CHAINS = /\b(starbucks|mcdonald|burger king|subway|dunkin|pret|le pain quotidien|blue bottle|joe & the juice|chipotle|sweetgreen|shake shack|panera|tim hortons|costa coffee|kfc|pizza hut|domino|taco bell|wendy|five guys|hudson eats|whole foods|7-eleven)\b/i;

async function prepare(body: any) {
  const started = Date.now();
  const query = String(body.query || "").trim().slice(0, 120);
  if (query.length < 3) return json({ error: "query is required, e.g. 'restaurants in Lower Manhattan'" }, 400);
  const limit = Math.min(Math.max(Number(body.limit) || 6, 1), 10);
  const places = await search(query, Math.min(Math.max(Number(body.pages) || 2, 1), 3), body.lang);
  const ids = places.map(p => p.place_id);
  const { data: seen } = await db.from("crq_outreach").select("place_id").in("place_id", ids.length ? ids : ["-"]);
  const known = new Set((seen || []).map(r => r.place_id));
  const nameCount = new Map<string, number>();
  for (const p of places) nameCount.set(norm(p.name), (nameCount.get(norm(p.name)) || 0) + 1);
  const address = (await setting("postal_address")) || "[postal address missing]";
  const dnc = new Set(((await db.from("crq_dnc").select("email")).data || []).map(r => r.email));
  const tally = { drafted: 0, no_email: 0, skipped: 0, already_known: 0, left_for_next_run: 0 };

  for (const p of places) {
    if (known.has(p.place_id)) { tally.already_known++; continue; }
    if (tally.drafted >= limit || Date.now() - started > 100_000) { tally.left_for_next_run++; continue; }
    const row: Record<string, unknown> = { place_id: p.place_id, name: p.name, address: p.address, country: p.country,
      rating: p.rating, reviews: p.reviews, website: p.website, phone: p.phone, maps: p.maps, query };
    let skip = "";
    if (CHAINS.test(p.name) || (nameCount.get(norm(p.name)) || 0) > 1) skip = "chain";
    else if (p.reviews >= 1000) skip = "already 1,000+ reviews";
    else if (p.rating == null || p.reviews < 3) skip = "too few reviews to compare";
    if (skip) { await db.from("crq_outreach").insert({ ...row, status: "skipped", note: skip }); tally.skipped++; continue; }
    if (!p.website) { await db.from("crq_outreach").insert({ ...row, status: "no_email", note: "no website: call or visit" }); tally.no_email++; continue; }
    const { email, why } = await emailOf(p.website, p.country);
    const domain = email?.split("@")[1] || "";
    if (!email || dnc.has(email) || dnc.has("@" + domain)) {
      await db.from("crq_outreach").insert({ ...row, status: "no_email", note: email ? "on the do-not-contact list" : why + ": call or visit" });
      tally.no_email++; continue;
    }
    const { data: dup } = await db.from("crq_outreach").select("id").eq("email", email).limit(1);
    if (dup?.length) { await db.from("crq_outreach").insert({ ...row, status: "skipped", note: "same email as another place" }); tally.skipped++; continue; }
    let check: Check;
    try { check = await freeCheck(p); } catch (e) {
      await db.from("crq_outreach").insert({ ...row, email, status: "skipped", note: "free check failed: " + (e as Error).message.slice(0, 120) });
      tally.skipped++; continue;
    }
    const lang = ["PT", "BR"].includes(p.country) ? "pt" : "en";
    const unsub = randomToken();
    const mail = compose(p, check, address, APP + "/unsubscribe?u=" + unsub, lang);
    if (!mail) {
      await db.from("crq_outreach").insert({ ...row, email, report_id: check.id, status: "skipped",
        note: "No supported, recent matching audit with at least three qualifying higher-volume peers; no proposal" });
      tally.skipped++; continue;
    }
    const saved = await db.from("crq_outreach").insert({ ...row, email, report_id: check.id, lang, unsub_token: unsub,
      subject: mail.subject, body: mail.text, status: "draft",
      note: PROPOSAL_CATALOG + " · " + mail.finding.plan + " · " + mail.finding.more + " of " + mail.finding.peerCount +
        " audited comparables had more reviews; consent and exact draft review required" });
    if (saved.error) throw new Error("Proposal draft could not be recorded");
    tally.drafted++;
  }
  return json({ query, found: places.length, ...tally });
}

/* ---------- 4. review, approve, send ---------- */
async function count(filter: (q: any) => any) {
  const { count } = await filter(db.from("crq_outreach").select("id", { count: "exact", head: true }));
  return count || 0;
}
const today = () => new Date().toISOString().slice(0, 10);

async function list(body: any) {
  const status = String(body.status || "draft");
  const q = db.from("crq_outreach").select("id,created_at,name,address,country,email,phone,rating,reviews,website,maps,report_id,subject,body,status,note,approved_at,sent_at,lang,query")
    .order("created_at", { ascending: false }).limit(Math.min(Number(body.limit) || 100, 300));
  const { data, error } = status === "all" ? await q : await q.eq("status", status);
  if (error) return json({ error: error.message }, 500);
  const counts: Record<string, number> = {};
  for (const s of ["draft", "approved", "sent", "no_email", "skipped", "unsubscribed", "failed"]) counts[s] = await count(q => q.eq("status", s));
  return json({ rows: data, counts, sent_today: await count(q => q.eq("status", "sent").gte("sent_at", today())),
    cap: await cap(), ready: await readyToSend() });
}

async function cap() {
  return Math.min(Math.max(Number(await setting("outreach_daily_cap")) || HARD_CAP, 0), HARD_CAP);
}
// A real postal address has a number and a street name, not only a ZIP code.
async function readyToSend(): Promise<{ ok: boolean; why: string[] }> {
  const why: string[] = [];
  const a = (await setting("postal_address")) || "";
  if (!(a.length >= 15 && /\d/.test(a) && /[a-z]{4,}/i.test(a.replace(/\b(usa|new york|ny)\b/gi, ""))))
    why.push("Postal address missing: US law needs a street address or a PO box in every email, not only the ZIP code.");
  if (!(await setting("resend_api_key"))) why.push("Email is not configured.");
  return { ok: !why.length, why };
}

async function mark(body: any, status: "approved" | "draft" | "skipped") {
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).slice(0, 100);
  if (!ids.length) return json({ error: "ids required" }, 400);
  const from = status === "draft" ? ["approved"] : ["draft", "approved"];
  const patch: Record<string, unknown> = { status, approved_at: status === "approved" ? new Date().toISOString() : null };
  if (status === "skipped") patch.note = "skipped by you";
  const { data, error } = await db.from("crq_outreach").update(patch).in("id", ids).in("status", from).select("id");
  if (error) return json({ error: error.message }, 500);
  return json({ changed: data?.length || 0 });
}

async function edit(body: any) {
  const subject = String(body.subject || "").trim().slice(0, 200), text = String(body.body || "").trim().slice(0, 6000);
  if (!subject || !text) return json({ error: "subject and body required" }, 400);
  const { data: row } = await db.from("crq_outreach").select("unsub_token").eq("id", String(body.id)).maybeSingle();
  if (!row) return json({ error: "not found" }, 404);
  if (!text.includes("/unsubscribe?u=" + row.unsub_token)) return json({ error: "Keep the unsubscribe link at the end of the email." }, 400);
  if (legacyRefundOffer.test(text) || !hasPolicyFooter(text)) return json({ error: "Remove the retired refund guarantee and keep the Terms and Refund Policy links in the email footer." }, 400);
  const { data, error } = await db.from("crq_outreach").update({ subject, body: text, status: "draft", approved_at: null })
    .eq("id", String(body.id)).in("status", ["draft", "approved"]).select("id");
  if (error) return json({ error: error.message }, 500);
  return json({ changed: data?.length || 0 });
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function toHtml(text: string) {
  const linked = esc(text).replace(/https:\/\/[^\s<]+/g, u => `<a href="${u}" style="color:#8a5a00">${u}</a>`);
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#fbf7f0"><div style="max-width:600px;margin:0 auto;font:15px/1.6 -apple-system,'Segoe UI',Arial,sans-serif;color:#1d1a16">` +
    linked.split(/\n{2,}/).map(p => `<p style="${p.startsWith("--\n") ? "margin:18px 0 0;font-size:12px;line-height:1.5;color:#52627a" : "margin:0 0 14px"}">${p.replace(/\n/g, "<br>")}</p>`).join("") + `</div></body></html>`;
}

async function send(body: any) {
  const ready = await readyToSend();
  if (!ready.ok) return json({ error: ready.why.join(" "), sent: 0 }, 409);
  const left = Math.max((await cap()) - (await count(q => q.eq("status", "sent").gte("sent_at", today()))), 0);
  if (!left) return json({ sent: 0, note: "Today's limit is reached. The rest goes tomorrow." });
  const { data: rows } = await db.from("crq_outreach").select("*").eq("status", "approved").order("approved_at")
    .limit(Math.min(left, 10, Number(body.max) || 10));
  const key = await setting("resend_api_key");
  const from = (await setting("outreach_from")) || (await setting("mail_from")) || "DNA WEB <accounts@iquash.com>";
  const replyTo = (await setting("reply_to")) || "info@dnaweb.ai";
  const dnc = new Set(((await db.from("crq_dnc").select("email")).data || []).map(r => r.email));
  const result = { sent: 0, failed: 0, blocked: 0 };
  for (const r of rows || []) {
    if (dnc.has(r.email) || dnc.has("@" + String(r.email).split("@")[1])) {
      await db.from("crq_outreach").update({ status: "unsubscribed", note: "on the do-not-contact list" }).eq("id", r.id);
      result.blocked++; continue;
    }
    // Retired policy copy or missing legal footer requires a new approval, never a silent change to an approved email.
    if (legacyRefundOffer.test(String(r.body || "")) || !hasPolicyFooter(String(r.body || ""))) {
      await db.from("crq_outreach").update({ status: "draft", approved_at: null, note: "Review current legal footer and remove retired refund offer" }).eq("id", r.id).eq("status", "approved");
      result.blocked++; continue;
    }
    // Claim the row first so two runs can never send the same email twice.
    const { data: claimed } = await db.from("crq_outreach").update({ status: "sending" }).eq("id", r.id).eq("status", "approved").select("id");
    if (!claimed?.length) continue;
    const oneClick = SELF + "?u=" + r.unsub_token;
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "Idempotency-Key": "crq-outreach-" + r.id },
      body: JSON.stringify({ from, to: [r.email], reply_to: replyTo, subject: r.subject, text: r.body, html: toHtml(r.body),
        headers: { "List-Unsubscribe": `<${oneClick}>, <mailto:info@dnaweb.ai?subject=unsubscribe>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }),
    });
    if (resp.ok) {
      const d = await resp.json().catch(() => ({}));
      await db.from("crq_outreach").update({ status: "sent", sent_at: new Date().toISOString(), provider_id: d.id || null }).eq("id", r.id);
      result.sent++;
    } else {
      await db.from("crq_outreach").update({ status: "failed", note: ("send failed " + resp.status + ": " + (await resp.text())).slice(0, 200) }).eq("id", r.id);
      result.failed++;
    }
    await new Promise(res => setTimeout(res, 1200));
  }
  return json(result);
}

/* ---------- 5. unsubscribe (public) ---------- */
async function unsubscribe(token: string) {
  if (!/^[0-9a-f]{36}$/.test(token)) return json({ error: "This unsubscribe link is not valid." }, 400);
  const { data: row } = await db.from("crq_outreach").select("id,email").eq("unsub_token", token).maybeSingle();
  if (!row) return json({ error: "This unsubscribe link is not valid." }, 404);
  if (row.email) await db.from("crq_dnc").upsert({ email: row.email, reason: "unsubscribe link" });
  await db.from("crq_outreach").update({ status: "unsubscribed", note: "unsubscribed by the business" }).eq("id", row.id);
  return json({ ok: true });
}

async function block(body: any) {
  const v = String(body.email || "").trim().toLowerCase();
  if (!/^(@[a-z0-9.-]+\.[a-z]{2,}|[^\s@]+@[a-z0-9.-]+\.[a-z]{2,})$/.test(v)) return json({ error: "email or @domain required" }, 400);
  await db.from("crq_dnc").upsert({ email: v, reason: String(body.reason || "added by you").slice(0, 120) });
  const q = db.from("crq_outreach").update({ status: "unsubscribed", note: "on the do-not-contact list" }).in("status", ["draft", "approved"]);
  await (v.startsWith("@") ? q.like("email", "%" + v) : q.eq("email", v));
  return json({ ok: true });
}

Deno.serve(async (req) => {
  CORS = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const u = new URL(req.url).searchParams.get("u");
  if (u) return await unsubscribe(u); // one-click unsubscribe from the mail client (RFC 8058)
  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  if (body.action === "unsubscribe") return await unsubscribe(String(body.u || ""));
  const expected = await setting("outreach_token");
  if (!same(req.headers.get("x-outreach-token") || "", expected || "")) return json({ error: "Not allowed." }, 403);
  try {
    switch (body.action) {
      case "find": return await find(body);
      case "prepare": return await prepare(body);
      case "list": return await list(body);
      case "approve": return await mark(body, "approved");
      case "unapprove": return await mark(body, "draft");
      case "skip": return await mark(body, "skipped");
      case "edit": return await edit(body);
      case "send": return await send(body);
      case "block": return await block(body);
      case "status": return json({ cap: await cap(), ready: await readyToSend() });
      default: return json({ error: "Unknown action." }, 400);
    }
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
