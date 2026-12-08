import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

const reportId = "00000000-0000-4000-8000-000000000001";
let account, payment, subscription, reads, handler;
const db = {
  auth: { getUser: async token => ({ data: { user: { id: token } } }) },
  from(table) {
    const filters = [];
    let patch;
    return {
      select() { return this; },
      eq(key, value) { filters.push([key, value]); return this; },
      update(value) { patch = value; return this; },
      async maybeSingle() {
        const row = table === "crq_reports" ? { id: reportId, user_id: "owner", status: "ready" } : account;
        if (!filters.every(([key, value]) => row[key] === value)) return { data: null };
        if (patch) Object.assign(row, patch);
        return { data: { ...row } };
      },
    };
  },
};
class StripeFixture {
  checkout = { sessions: { retrieve: async id => {
    assert.equal(id, account.stripe_session);
    reads++;
    return payment;
  } } };
  subscriptions = { retrieve: async id => {
    assert.equal(id, subscription.id);
    return subscription;
  } };
}
globalThis.protectFixtures = { db, StripeFixture };
registerHooks({ resolve(specifier, context, next) {
  const source = specifier.startsWith("jsr:@supabase/") ? "export const createClient=()=>globalThis.protectFixtures.db" :
    specifier.startsWith("npm:stripe@") ? "export default globalThis.protectFixtures.StripeFixture" : null;
  return source ? { shortCircuit: true, url: "data:text/javascript," + encodeURIComponent(source) } : next(specifier, context);
} });
globalThis.Deno = { serve(fn) { handler = fn; }, env: { get(name) {
  if (name === "REVIEWGUARD_STRIPE_RESTRICTED_KEY") return "rk_live_fixture";
} } };
await import("../functions/reviewguard-billing/index.ts");
beforeEach(() => {
  reads = 0;
  account = { report_id: reportId, owner_id: "owner", checkout_request: "attempt", stripe_customer: "cus_fixture",
    stripe_session: "cs_live_fixture", stripe_subscription: null, subscription_status: "pending", active: false, revision: 0 };
  payment = { id: account.stripe_session, livemode: true, status: "complete", mode: "subscription", payment_status: "paid",
    customer: account.stripe_customer, client_reference_id: reportId, metadata: { checkout_request: "attempt" }, subscription: "sub_fixture" };
  subscription = { id: "sub_fixture", livemode: true, customer: account.stripe_customer, status: "active",
    metadata: { report_id: reportId, checkout_request: "attempt" }, items: { has_more: false, data: [{ quantity: 1, price: {
      id: "price_1UkRRwBEHu8aLAZHeQkmlIK2", active: true, livemode: true, currency: "usd", unit_amount: 29900,
      recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
    } }] } };
});
function status(owner = "owner") {
  return handler(new Request("https://example.test/reviewguard-billing", { method: "POST",
    headers: { Authorization: "Bearer " + owner }, body: JSON.stringify({ action: "status", report_id: reportId }) }));
}
test("a paid return recovers a delayed webhook once for its report owner", async () => {
  assert.deepEqual(await (await status()).json(), { active: true, status: "active" });
  await status();
  assert.equal(account.revision, 1);
  assert.equal(reads, 1);
});
test("another owner cannot retrieve or activate the payment", async () => {
  assert.equal((await status("other")).status, 404);
  assert.equal(reads, 0);
});
test("unpaid, unrelated and test sessions cannot activate Protect", async () => {
  for (const patch of [{ id: "other" }, { payment_status: "unpaid" }, { customer: "other" },
    { livemode: false }, { metadata: {} }, { client_reference_id: "other" }]) {
    const original = payment;
    payment = { ...original, ...patch };
    assert.equal((await (await status()).json()).active, false);
    assert.equal(account.revision, 0);
    payment = original;
  }
});
test("an incorrect monthly price cannot grant access", async () => {
  subscription.items.data[0].price.unit_amount = 4900;
  assert.equal((await (await status()).json()).active, false);
});
