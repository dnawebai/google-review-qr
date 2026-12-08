// Stripe webhook: marks a report paid when its Checkout Session completes.
// The signing secret is kept in crq_settings (key stripe_webhook_secret) or the STRIPE_WEBHOOK_SECRET env var.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { checkoutPlan } from "../_shared/checkout-plan.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function secret() {
  const env = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (env) return env;
  const { data } = await db.from("crq_settings").select("value").eq("key", "stripe_webhook_secret").maybeSingle();
  return data?.value ?? "";
}

async function setting(key: string) {
  const env = Deno.env.get(key.toUpperCase());
  if (env) return env;
  const { data } = await db.from("crq_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? "";
}

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

// Tells the team about a new order. A failure here never fails the webhook: the order is already saved.
async function notifyOrder(o: { id: string; name: string; plan: string; email: string | null; amount: number; currency: string }) {
  try {
    const key = Deno.env.get("RESEND_API_KEY") || (await setting("resend_api_key"));
    if (!key) return;
    const to = (await setting("orders_email")) || "info@dnaweb.ai";
    const from = (await setting("mail_from")) || "DNA WEB <onboarding@resend.dev>";
    const site = (await setting("site_url")) || "https://dnaweb-client-reviews-qr.vercel.app";
    const kit = o.plan === "kit";
    const price = (o.amount / 100).toFixed(2) + " " + (o.currency || "usd").toUpperCase();
    const link = site + "/?r=" + encodeURIComponent(o.id);
    const subject = (kit ? "New Kit order, Google setup needed: " : "New report order: ") + o.name;
    const lines = [
      ["Business", o.name], ["Plan", kit ? "Review Booster Kit" : "Full report"], ["Paid", price],
      ["Customer email", o.email || "not given"], ["Report", link],
    ];
    const text = lines.map(([k, v]) => k + ": " + v).join("\n") + (kit ? "\n\nNext step: contact the customer to get manager access to their Google Business Profile." : "");
    const html = '<div style="font:15px/1.5 Arial,sans-serif;color:#0f1b2d"><h2 style="margin:0 0 12px">' + esc(subject) + '</h2><table cellpadding="4">' +
      lines.map(([k, v]) => '<tr><td style="color:#52627a">' + esc(k) + "</td><td><b>" + (k === "Report" ? '<a href="' + esc(v) + '">' + esc(v) + "</a>" : esc(v)) + "</b></td></tr>").join("") +
      "</table>" + (kit ? '<p style="margin-top:16px">Next step: contact the customer to get manager access to their Google Business Profile.</p>' : "") + "</div>";
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], ...(o.email ? { reply_to: o.email } : {}), subject, html, text }),
    });
    if (!r.ok) console.error("order email failed", r.status, (await r.text()).slice(0, 200));
  } catch (e) { console.error("order email failed", e); }
}

async function verify(payload: string, header: string, key: string) {
  const parts = Object.fromEntries(header.split(",").map(p => p.split("=") as [string, string]).filter(p => p.length === 2)) as Record<string, string>;
  const sigs = header.split(",").filter(p => p.startsWith("v1=")).map(p => p.slice(3));
  const t = parts.t;
  if (!t || !/^\d+$/.test(t) || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(t + "." + payload)));
  const hex = Array.from(mac, b => b.toString(16).padStart(2, "0")).join("");
  return sigs.some(s => s.length === hex.length && [...s].every((c, i) => c === hex[i]));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const payload = await req.text();
  const key = await secret();
  if (!key || !(await verify(payload, req.headers.get("stripe-signature") || "", key))) return new Response("bad signature", { status: 400 });
  const evt = JSON.parse(payload);
  if (evt.type === "checkout.session.completed" || evt.type === "checkout.session.async_payment_succeeded") {
    const s = evt.data.object;
    const id = s.client_reference_id;
    if (id && s.id && /^[0-9a-f-]{36}$/i.test(id)) {
      const plan = await checkoutPlan(s, setting);
      if (plan) {
        const { data: row, error: readError } = await db.from("crq_reports")
          .select("id,plan,email,name,paid_at,user_id,status").eq("id", id).maybeSingle();
        if (readError) return new Response("Retry checkout fulfillment", { status: 503 });
        if (row?.user_id && row.status === "ready" && (!row.paid_at || (row.plan === "report" && plan === "kit"))) {
          const email = row.email || s.customer_details?.email || null;
          const query = db.from("crq_reports").update({
            paid_at: row.paid_at || new Date().toISOString(),
            stripe_session: s.id,
            plan,
            email,
            ...(plan === "kit" ? { setup_status: "requested" } : {}),
          }).eq("id", id);
          const eligible = row.paid_at ? query.eq("plan", "report") : query.is("paid_at", null);
          const { data: saved, error } = await eligible.select("id").maybeSingle();
          if (error) return new Response("Retry checkout fulfillment", { status: 503 });
          if (saved && !row.paid_at) await notifyOrder({ id, name: row.name || "Unnamed business", plan, email, amount: s.amount_total ?? 0, currency: s.currency });
        }
      }
    }
  }
  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
