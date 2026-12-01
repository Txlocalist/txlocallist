import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import dotenv from "dotenv";
import Stripe from "stripe";

// Read only the explicitly selected local/sandbox configuration, never .env.
const local = await readFile(new URL("../.env.local", import.meta.url), "utf8").then(dotenv.parse).catch(() => ({}));
const key = process.env.LOCAL90_STRIPE_TEST_KEY || local.STRIPE_SECRET_KEY;
if (!key?.startsWith("sk_test_")) throw new Error("A sandbox sk_test_ key is required in LOCAL90_STRIPE_TEST_KEY or .env.local. Live keys are forbidden.");
const stripe = new Stripe(key);
let clock, product, price;
async function waitForClock() {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    const current = await stripe.testHelpers.testClocks.retrieve(clock.id);
    if (current.status === "ready") return;
    if (current.status === "internal_failure") throw new Error("Stripe test clock failed.");
    await delay(750);
  }
  throw new Error("Timed out waiting for the Stripe test clock.");
}
try {
  const start = Math.floor(Date.now() / 1000);
  clock = await stripe.testHelpers.testClocks.create({ frozen_time: start, name: "TX Localist LOCAL90 validation" });
  product = await stripe.products.create({ name: "LOCAL90 automated sandbox check", metadata: { purpose: "local90_validation" } });
  price = await stripe.prices.create({ product: product.id, unit_amount: 1000, currency: "usd", recurring: { interval: "month" } });
  async function createTrial() {
    const customer = await stripe.customers.create({ test_clock: clock.id, name: "LOCAL90 sandbox fixture" });
    const paymentMethod = await stripe.paymentMethods.attach("pm_card_visa", { customer: customer.id });
    await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: paymentMethod.id } });
    const subscription = await stripe.subscriptions.create({ customer: customer.id, items: [{ price: price.id }], trial_period_days: 90, default_payment_method: paymentMethod.id, trial_settings: { end_behavior: { missing_payment_method: "cancel" } }, metadata: { purpose: "local90_validation" } });
    assert.equal(subscription.status, "trialing");
    assert.equal(subscription.trial_end - subscription.trial_start, 90 * 86400);
    return { customer, subscription };
  }
  const continuing = await createTrial();
  const canceling = await createTrial();
  await stripe.subscriptions.cancel(canceling.subscription.id);
  const checkout = await stripe.checkout.sessions.create({ mode: "subscription", customer: continuing.customer.id, line_items: [{ price: price.id, quantity: 1 }], payment_method_collection: "always", payment_method_types: ["card"], subscription_data: { trial_period_days: 90 }, success_url: "https://example.test/success", cancel_url: "https://example.test/cancel" });
  assert.equal(checkout.payment_method_collection, "always");
  assert.deepEqual(checkout.payment_method_types, ["card"]);
  await stripe.checkout.sessions.expire(checkout.id);
  for (const offset of [30, 60, 91]) {
    await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: start + offset * 86400 });
    await waitForClock();
  }
  let active = await stripe.subscriptions.retrieve(continuing.subscription.id);
  assert.equal(active.status, "active");
  // A newly opened invoice is finalized and collected after Stripe's one-hour delay.
  await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: start + 92 * 86400 });
  await waitForClock();
  active = await stripe.subscriptions.retrieve(continuing.subscription.id);
  const invoices = await stripe.invoices.list({ customer: continuing.customer.id, limit: 10 });
  assert(invoices.data.some((invoice) => invoice.status === "paid" && invoice.amount_paid === 1000));
  const cancelledInvoices = await stripe.invoices.list({ customer: canceling.customer.id, limit: 10 });
  assert(!cancelledInvoices.data.some((invoice) => invoice.amount_paid > 0));
  console.log(JSON.stringify({ passed: true, exactTrialDays: 90, cardRequiredInCheckout: true, convertsToMonthlyCents: 1000, cancelledTrialCharged: false }));
} finally {
  if (clock) await stripe.testHelpers.testClocks.del(clock.id);
  if (price) await stripe.prices.update(price.id, { active: false });
  if (product) await stripe.products.update(product.id, { active: false });
}
