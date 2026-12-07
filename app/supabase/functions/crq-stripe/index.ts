// Stripe webhook: marks a report paid when its Checkout Session completes.
// The signing secret is kept in crq_settings (key stripe_webhook_secret) or the STRIPE_WEBHOOK_SECRET env var.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function secret() {
  const env = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (env) return env;
  const { data } = await db.from("crq_settings").select("value").eq("key", "stripe_webhook_secret").maybeSingle();
  return data?.value ?? "";
}

async function verify(payload: string, header: string, key: string) {
  const parts = Object.fromEntries(header.split(",").map(p => p.split("=") as [string, string]).filter(p => p.length === 2)) as Record<string, string>;
  const sigs = header.split(",").filter(p => p.startsWith("v1=")).map(p => p.slice(3));
  const t = parts.t;
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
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
    const paid = s.payment_status === "paid" || s.payment_status === "no_payment_required";
    if (id && paid && /^[0-9a-f-]{36}$/i.test(id)) {
      const kit = (await db.from("crq_settings").select("value").eq("key", "stripe_link_kit_id").maybeSingle()).data?.value;
      const plan = s.payment_link && kit && s.payment_link === kit ? "kit" : (s.metadata?.plan || (s.amount_total >= 10000 ? "kit" : "report"));
      const { data: row } = await db.from("crq_reports").select("id,plan,email").eq("id", id).maybeSingle();
      if (row) {
        await db.from("crq_reports").update({
          paid_at: new Date().toISOString(), stripe_session: s.id,
          plan: row.plan === "kit" ? "kit" : plan,
          email: row.email || s.customer_details?.email || null,
          ...(plan === "kit" ? { setup_status: "requested" } : {}),
        }).eq("id", id);
      }
    }
  }
  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
