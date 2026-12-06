const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

test("shipment readiness helper validates delivery address, recipient and measured parcel", () => {
  const source = read("apps/web/src/lib/shipping/readiness.ts");
  assert.match(source, /customer_name/);
  assert.match(source, /customer_phone/);
  assert.match(source, /delivery_postal_code/);
  assert.match(source, /parcel_weight_grams/);
  assert.match(source, /parcel_length_cm/);
  assert.match(source, /parcel_width_cm/);
  assert.match(source, /parcel_height_cm/);
  assert.match(source, /getShipmentDataBlockers/);
});

test("tracking API rejects cancelled orders and protects against a cancellation race", () => {
  const route = read("apps/web/src/app/api/staff/orders/[id]/tracking/route.ts");
  assert.match(route, /current\.order_status === "Cancelled"/);
  assert.match(route, /CANCELLED_ORDER_CANNOT_BE_DISPATCHED/);
  assert.match(route, /order_status=neq\.Cancelled/);
});

test("tracking API preserves saved courier and tracking fields when request fields are omitted", () => {
  const route = read("apps/web/src/app/api/staff/orders/[id]/tracking/route.ts");
  assert.match(route, /parsed\.data\.courierName\?\.trim\(\) \|\| current\.courier_name/);
  assert.match(route, /parsed\.data\.trackingReference\?\.trim\(\) \|\| current\.tracking_reference/);
  assert.match(route, /parsed\.data\.trackingUrl\?\.trim\(\) \|\| current\.tracking_url/);
  assert.doesNotMatch(route, /courierName: z\.string\(\)[\s\S]{0,80}\.default\(""\)/);
});

test("dispatch transition requires complete shipment readiness and tracking identifiers", () => {
  const route = read("apps/web/src/app/api/staff/orders/[id]/tracking/route.ts");
  assert.match(route, /getShipmentDataBlockers\(current\)/);
  assert.match(route, /SHIPMENT_NOT_READY/);
  assert.match(route, /COURIER_AND_TRACKING_REFERENCE_REQUIRED/);
  assert.match(route, /current\.delivery_status === "pending" && parsed\.data\.deliveryStatus === "dispatched"/);
});

test("readiness endpoint shares the same physical shipment-data validation", () => {
  const route = read("apps/web/src/app/api/staff/orders/[id]/shiprocket-readiness/route.ts");
  assert.match(route, /getShipmentDataBlockers\(order\)/);
  assert.match(route, /customer_name,customer_phone/);
  assert.match(route, /apiBookingEnabled: false/);
  assert.match(route, /integrationMode: "manual_only"/);
});

test("customer order API enforces identity, server pricing, rate limit and idempotency", () => {
  const route = read("apps/web/src/app/api/orders/route.ts");
  const migration = read("supabase/migrations/014_customer_order_management.sql");
  assert.match(route, /enforcePublicRateLimit\(request, "customer_order_create"/);
  assert.match(route, /getCustomerSession\(\)/);
  assert.match(route, /product\.price/);
  assert.match(route, /findIdempotentOrder/);
  assert.match(route, /repeatedRequest: true/);
  assert.match(migration, /orders_idempotency_key_unique_idx/);
  assert.match(migration, /customer_user_id/);
});

test("Razorpay webhook validates raw-body HMAC, payment amount/currency and duplicate event IDs", () => {
  const webhook = read("supabase/functions/razorpay-webhook/index.ts");
  assert.match(webhook, /const raw = await req\.text\(\)/);
  assert.match(webhook, /x-razorpay-signature/);
  assert.match(webhook, /x-razorpay-event-id/);
  assert.match(webhook, /hmac\(secret, raw\)/);
  assert.match(webhook, /payment\.amount\) !== sub\.amount_paise/);
  assert.match(webhook, /payment\.currency !== sub\.currency/);
  assert.match(webhook, /activate_customer_subscription/);
  assert.match(webhook, /event_id: eventId/);
  assert.match(webhook, /eventError\.code !== '23505'/);
});

test("shipping remains fail-closed and does not invent live provider calls", () => {
  const adapter = read("apps/web/src/lib/shipping/adapter.ts");
  assert.match(adapter, /ShippingIntegrationDisabledError/);
  assert.match(adapter, /if \(!adapter\)/);
  assert.doesNotMatch(adapter, /fetch\s*\(/);
  assert.doesNotMatch(adapter, /SHIPROCKET_API|SHIPROCKET_TOKEN/);
});


test("shipment data helper accepts complete parcels and blocks incomplete or invalid data", async () => {
  const ts = require("typescript");
  const source = read("apps/web/src/lib/shipping/readiness.ts");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const moduleUrl = "data:text/javascript;base64," + Buffer.from(compiled).toString("base64");
  const readiness = await import(moduleUrl);
  const completeOrder = {
    fulfilment_type: "delivery",
    customer_name: "Test Customer",
    customer_phone: "+919876543210",
    delivery_address_line1: "12 Model Town",
    delivery_city: "Ludhiana",
    delivery_state: "Punjab",
    delivery_postal_code: "141002",
    delivery_country: "India",
    parcel_weight_grams: 450,
    parcel_length_cm: 18,
    parcel_width_cm: 12,
    parcel_height_cm: 5.5,
  };
  assert.deepEqual(readiness.getShipmentDataBlockers(completeOrder), []);

  const invalidOrder = {
    ...completeOrder,
    customer_phone: "123",
    delivery_postal_code: "14100",
    parcel_weight_grams: null,
    parcel_height_cm: null,
  };
  const blockers = readiness.getShipmentDataBlockers(invalidOrder);
  assert.ok(blockers.some(message => /recipient phone/i.test(message)));
  assert.ok(blockers.some(message => /PIN code/i.test(message)));
  assert.ok(blockers.some(message => /parcel weight/i.test(message)));
  assert.ok(blockers.some(message => /dimensions/i.test(message)));
});
