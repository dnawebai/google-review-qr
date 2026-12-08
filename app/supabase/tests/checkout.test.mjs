import { createHmac } from "node:crypto";
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const reportId = "00000000-0000-4000-8000-000000000001";
const freshReport = () => ({ id: reportId, name: "Casa Cipriani New York", status: "ready", user_id: null });
let report;
let session;
const settings = new Map([
  ["STRIPE_LINK_REPORT", "https://buy.stripe.com/test_sample_report"],
  ["STRIPE_LINK_KIT", "https://buy.stripe.com/test_sample_kit"],
  ["STRIPE_LINK_REPORT_ID", "plink_test_report"],
  ["STRIPE_LINK_KIT_ID", "plink_test_kit"],
  ["STRIPE_SECRET_KEY", "fixture-only"],
  ["STRIPE_WEBHOOK_SECRET", "fixture-signing-key"],
]);
const db = {
  auth: { getUser: async (token) => ({ data: { user: { id: token.split(".")[0], email: "qa@example.test" } } }) },
  from(table) {
    const filters = new Map();
    let patch;
    let columns;
    return {
      select(value) { columns = value; return this; },
      update(value) { patch = value; return this; },
      eq(key, value) { filters.set(key, value); return this; },
      is(key, value) { filters.set(key, value); return this; },
      async maybeSingle() {
        const matched = table === "crq_reports" && [...filters].every(([key, value]) => (report[key] ?? null) === value);
        if (!matched) return { data: null };
        if (patch) report = { ...report, ...patch };
        const data = !columns || columns === "*" ? { ...report } :
          Object.fromEntries(columns.split(",").map(key => [key, report[key]]));
        return { data };
      },
    };
  },
};

const fakeSupabase = "data:text/javascript,export const createClient = () => globalThis.checkoutTestDb;";
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("jsr:@supabase/")) return { shortCircuit: true, url: fakeSupabase };
    return next(specifier, context);
  },
});
globalThis.checkoutTestDb = db;
const handlers = [];
globalThis.Deno = { env: { get: (key) => settings.get(key) }, serve: (handler) => handlers.push(handler) };
globalThis.fetch = async (url) => {
  assert.match(String(url), /^https:\/\/api\.stripe\.com\/v1\/checkout\/sessions\//);
  return Response.json(session);
};
await import("../functions/crq/index.ts");
await import("../functions/crq-stripe/index.ts");
const [api, webhook] = handlers;
const call = (action, body, account = "owner") => api(new Request("https://example.test/crq", {
  method: "POST",
  headers: account ? { Authorization: "Bearer " + account + ".fixture.token" } : {},
  body: JSON.stringify({ action, id: reportId, ...body }),
}));
const payment = (patch = {}) => ({
  id: "cs_test_Sample", mode: "payment", payment_status: "paid",
  client_reference_id: reportId, payment_link: "plink_test_report", amount_total: 18700, ...patch,
});
function deliver(payment, { timestamp = String(Math.floor(Date.now() / 1000)), valid = true } = {}) {
  const body = JSON.stringify({ type: "checkout.session.completed", data: { object: payment } });
  const signature = valid ? createHmac("sha256", settings.get("STRIPE_WEBHOOK_SECRET")).update(timestamp + "." + body).digest("hex") : "invalid";
  return webhook(new Request("https://example.test/crq-stripe", {
    method: "POST", headers: { "Stripe-Signature": "t=" + timestamp + ",v1=" + signature }, body,
  }));
}
test("both checkout links carry the right plan and refuse non-owner access", async () => {
  report = freshReport();
  assert.equal((await call("checkout", { plan: "report" }, null)).status, 401);
  assert.equal((await call("checkout", { plan: "invalid" })).status, 400);
  for (const plan of ["report", "kit"]) {
    const response = await call("checkout", { plan });
    assert.equal(response.status, 200);
    const link = new URL((await response.json()).url);
    assert.equal(link.pathname, "/test_sample_" + plan);
    assert.equal(link.searchParams.get("client_reference_id"), reportId);
  }
  assert.equal((await call("checkout", { plan: "kit" }, "other")).status, 403);
});
test("return confirmation rejects unrelated, mismatched and unpaid payments", async () => {
  report = { ...freshReport(), user_id: "owner", stripe_session: "cs_test_Sample" };
  for (const patch of [
    { client_reference_id: "another-report" },
    { payment_status: "unpaid" },
    { payment_link: "plink_unknown", amount_total: 99999 },
    { mode: "subscription" },
  ]) {
    session = payment(patch);
    assert.equal((await (await call("confirm", { session: session.id })).json()).full, false);
    assert.equal(report.paid_at, undefined);
  }
  session = payment();
  assert.equal((await (await call("confirm", { session: session.id })).json()).plan, "report");
  assert.equal((await call("checkout", { plan: "report" })).status, 409);
});
test("signed webhook selects kit by link, ignores replay and rejects invalid signatures", async () => {
  report = { ...freshReport(), user_id: "owner" };
  const kit = payment({ payment_link: "plink_test_kit", amount_total: 1000 });
  assert.equal((await deliver(kit, { valid: false })).status, 400);
  assert.equal((await deliver(kit, { timestamp: "invalid" })).status, 400);
  await deliver(payment({ payment_link: "plink_unknown" }));
  assert.equal(report.paid_at, undefined);
  assert.equal((await deliver(kit)).status, 200);
  assert.equal(report.plan, "kit");
  assert.equal(report.setup_status, "requested");
  const paidAt = report.paid_at;
  report.setup_status = "done";
  await deliver(kit);
  await deliver(payment());
  assert.equal(report.paid_at, paidAt);
  assert.equal(report.setup_status, "done");
  assert.equal(report.plan, "kit");
});
