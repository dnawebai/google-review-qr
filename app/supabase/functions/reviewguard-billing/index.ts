import { createClient } from "jsr:@supabase/supabase-js@2";
import Stripe from "npm:stripe@18.5.0";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const table = "crq_protect_accounts";
const cors = {
  "Access-Control-Allow-Origin": "https://dnaweb.ai",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors });
const required = (name: string) => {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error("Missing billing configuration");
  return value;
};
const protectPriceId = "price_1UkRRwBEHu8aLAZHeQkmlIK2";
function stripeClient() {
  const key = required("REVIEWGUARD_STRIPE_RESTRICTED_KEY");
  if (!key.startsWith("rk_live_")) throw new Error("Live restricted key required");
  return new Stripe(key);
}
function approvedPrice(p: Stripe.Price) {
  return p.id === protectPriceId && p.livemode && p.currency === "usd" && p.unit_amount === 29900 &&
    p.recurring?.interval === "month" && p.recurring.interval_count === 1 && p.recurring.usage_type === "licensed";
}
type Account = {
  report_id: string; owner_id: string; stripe_customer: string | null; checkout_request: string;
  stripe_session: string | null; stripe_subscription: string | null; subscription_status: string;
  active: boolean; revision: number;
};
async function single(query: PromiseLike<{ data: unknown; error: unknown }>) {
  const { data, error } = await query;
  if (error) throw new Error("Billing storage unavailable");
  return data as Account | null;
}
async function update(row: Account, patch: Partial<Account>) {
  const saved = await single(db.from(table).update({ ...patch, revision: row.revision + 1 })
    .eq("report_id", row.report_id).eq("revision", row.revision).select().maybeSingle());
  if (!saved) throw new Error("Billing state changed, retry");
  return saved;
}
async function checkout(stripe: Stripe, row: Account) {
  if (row.stripe_subscription && !["canceled", "incomplete_expired"].includes(row.subscription_status))
    return reply(409, { error: "A subscription already exists." });
  const price = await stripe.prices.retrieve(protectPriceId);
  if (!price.active || !approvedPrice(price)) throw new Error("Unexpected Protect price");
  if (row.stripe_session) {
    const previous = await stripe.checkout.sessions.retrieve(row.stripe_session);
    if (!previous.livemode || previous.customer !== row.stripe_customer) throw new Error("Session mismatch");
    if (previous.status === "open" && previous.url) return reply(200, { url: previous.url });
    if (previous.status !== "expired" && !["canceled", "incomplete_expired"].includes(row.subscription_status))
      return reply(409, { error: "Payment confirmation is pending." });
    row = await update(row, { stripe_session: null, stripe_subscription: null, subscription_status: "pending",
      active: false, checkout_request: crypto.randomUUID() });
  }
  if (!row.stripe_customer) {
    const customer = await stripe.customers.create({ metadata: { report_id: row.report_id } },
      { idempotencyKey: "protect-customer-" + row.report_id });
    if (!customer.livemode) throw new Error("Unexpected customer mode");
    row = await update(row, { stripe_customer: customer.id });
  }
  const metadata = { report_id: row.report_id, checkout_request: row.checkout_request };
  const path = "https://dnaweb.ai/reviews/qr/?r=" + row.report_id;
  const session = await stripe.checkout.sessions.create({
    mode: "subscription", customer: row.stripe_customer!, line_items: [{ price: price.id, quantity: 1 }],
    payment_method_types: ["card"], adaptive_pricing: { enabled: false }, client_reference_id: row.report_id,
    metadata, subscription_data: { metadata }, success_url: path + "&protect=returned", cancel_url: path,
  }, { idempotencyKey: "protect-session-" + row.checkout_request });
  if (!session.livemode || !session.url || new URL(session.url).origin !== "https://checkout.stripe.com")
    throw new Error("Unexpected Checkout response");
  await update(row, { stripe_session: session.id });
  return reply(200, { url: session.url });
}
async function paidSubscription(stripe: Stripe, row: Account, sessionId: string) {
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.id !== row.stripe_session || !session.livemode || session.status !== "complete" ||
      session.mode !== "subscription" || session.payment_status !== "paid" ||
      session.customer !== row.stripe_customer || session.client_reference_id !== row.report_id ||
      session.metadata?.checkout_request !== row.checkout_request || typeof session.subscription !== "string")
    return null;
  return session.subscription;
}
async function synchronizeSubscription(stripe: Stripe, row: Account, id: string) {
  const sub = await stripe.subscriptions.retrieve(id);
  const item = sub.items.data[0];
  const matches = sub.livemode && sub.customer === row.stripe_customer && sub.metadata.report_id === row.report_id &&
    sub.metadata.checkout_request === row.checkout_request && !sub.items.has_more && sub.items.data.length === 1 &&
    item?.quantity === 1 && approvedPrice(item.price);
  return await update(row, { stripe_subscription: id, subscription_status: sub.status, active: matches && sub.status === "active" });
}

async function webhook(req: Request) {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return reply(400, { error: "Signature required." });
  const signingSecret = required("REVIEWGUARD_STRIPE_WEBHOOK_SECRET");
  let event: Stripe.Event;
  try {
    event = await Stripe.webhooks.constructEventAsync(await req.text(), signature, signingSecret,
      300, Stripe.createSubtleCryptoProvider());
  } catch { return reply(400, { error: "Invalid signature." }); }
  if (!event.livemode) return reply(400, { error: "Live event required." });
  const completed = event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded";
  if (!completed && !event.type.startsWith("customer.subscription.")) return reply(200, { received: true });
  const obj = event.data.object as Stripe.Subscription | Stripe.Checkout.Session;
  if (typeof obj.customer !== "string") return reply(200, { received: true });
  const row = await single(db.from(table).select().eq("stripe_customer", obj.customer).maybeSingle());
  if (!row) return reply(200, { received: true });
  const stripe = stripeClient();
  let id = obj.id;
  if (completed) {
    if (obj.id !== row.stripe_session) {
      if (!row.stripe_session && obj.metadata?.checkout_request === row.checkout_request)
        throw new Error("Checkout persistence pending");
      return reply(200, { received: true });
    }
    const subscription = await paidSubscription(stripe, row, obj.id);
    if (!subscription) return reply(200, { received: true });
    id = subscription;
  } else if (row.stripe_subscription !== id) return reply(200, { received: true });
  await synchronizeSubscription(stripe, row, id);
  return reply(200, { received: true });
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method === "GET" && new URL(req.url).pathname.endsWith("/availability")) {
    return Response.json({ available: Deno.env.get("REVIEWGUARD_LIVE_CHECKOUT_ENABLED") === "1" },
      { headers: { ...cors, "Cache-Control": "no-store" } });
  }
  if (req.method !== "POST") return reply(405, { error: "POST required." });
  try {
    if (new URL(req.url).pathname.endsWith("/webhook")) return await webhook(req);
    const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply(401, { error: "Sign in first." });
    const user = (await db.auth.getUser(token)).data.user;
    if (!user) return reply(401, { error: "Sign in first." });
    const body = await req.json().catch(() => null);
    if (!body || !["status","checkout"].includes(body.action) || typeof body.report_id !== "string" ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.report_id)) return reply(400, { error: "Invalid report or action." });
    const report = await single(db.from("crq_reports").select("id").eq("id", body.report_id)
      .eq("user_id", user.id).eq("status", "ready").maybeSingle());
    if (!report) return reply(404, { error: "Report unavailable." });
    if (body.action === "checkout") {
      if (Deno.env.get("REVIEWGUARD_LIVE_CHECKOUT_ENABLED") !== "1") return reply(503, { error: "Protect checkout is pending launch." });
      required("REVIEWGUARD_STRIPE_WEBHOOK_SECRET");
      const { error } = await db.from(table).upsert({ report_id: body.report_id, owner_id: user.id },
        { onConflict: "report_id", ignoreDuplicates: true });
      if (error) throw new Error("Could not initialize account");
    }
    let row = await single(db.from(table).select().eq("report_id", body.report_id).eq("owner_id", user.id).maybeSingle());
    if (body.action === "status") {
      if (row?.stripe_session && !row.stripe_subscription) {
        const stripe = stripeClient();
        const subscription = await paidSubscription(stripe, row, row.stripe_session);
        if (subscription) row = await synchronizeSubscription(stripe, row, subscription);
      }
      return reply(200, { active: row?.active ?? false, status: row?.subscription_status ?? "none" });
    }
    if (!row) return reply(409, { error: "Account ownership requires reconciliation." });
    return await checkout(stripeClient(), row);
  } catch { return reply(503, { error: "Billing temporarily unavailable. Retry shortly." }); }
});
