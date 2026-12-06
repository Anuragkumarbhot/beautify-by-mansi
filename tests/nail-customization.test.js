import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(
  new URL("../apps/web/src/features/catalogue/nail-customization.ts", import.meta.url),
  "utf8"
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;
const moduleUrl = "data:text/javascript;base64," + Buffer.from(compiled).toString("base64");
const customizationModule = await import(moduleUrl);

test("default nail customization is a valid supported configuration", () => {
  assert.equal(
    customizationModule.isNailCustomization(customizationModule.DEFAULT_NAIL_CUSTOMIZATION),
    true
  );
});

test("validates shape, colour, finish and decoration against supported options", () => {
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#641c37",
      finish: "chrome",
      decoration: "pearls",
    }),
    true
  );

  assert.equal(
    customizationModule.isNailCustomization({
      shape: "stiletto",
      color: "#641c37",
      finish: "chrome",
      decoration: "pearls",
    }),
    false
  );
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "square",
      color: "#123456",
      finish: "gloss",
      decoration: "none",
    }),
    false
  );
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "almond",
      color: "#d9a7a0",
      finish: "glitter",
      decoration: "none",
    }),
    false
  );
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "almond",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "charms",
    }),
    false
  );
});

test("validates per-nail colour and decoration overrides", () => {
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        little: { color: "#a51f43", decoration: "pearls" },
        middle: { color: "#c49a55", decoration: "gold-lines" },
      },
    }),
    true
  );

  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        unknown: { color: "#a51f43", decoration: "pearls" },
      },
    }),
    false
  );

  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        thumb: { color: "#123456", decoration: "pearls" },
      },
    }),
    false
  );

  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        ring: { color: "#a51f43", decoration: "charms" },
      },
    }),
    false
  );
});

test("includes individual nail instructions in the saved design summary", () => {
  assert.equal(
    customizationModule.describeNailCustomization({
      shape: "almond",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        little: { color: "#a51f43", decoration: "pearls" },
      },
    }),
    "Almond · Blush rose · Gloss · No extra art · Individual nails: Pinky: Cherry red / Pearl accents"
  );
});

test("validates saved per-product design previews", () => {
  const validPreview = {
    productId: "rose-french",
    customization: {
      shape: "square",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        thumb: { color: "#641c37", decoration: "gold-lines" },
      },
    },
  };

  assert.equal(customizationModule.isSavedNailDesignPreview(validPreview), true);
  assert.equal(
    customizationModule.isSavedNailDesignPreview({
      productId: "",
      customization: validPreview.customization,
    }),
    false
  );
  assert.equal(
    customizationModule.isSavedNailDesignPreview({
      productId: "rose-french",
      customization: { ...validPreview.customization, nailEdits: { unknown: {} } },
    }),
    false
  );
  assert.equal(customizationModule.isSavedNailDesignPreview(null), false);
});

test("nail position map covers the five fingers in render order", () => {
  assert.deepEqual(
    customizationModule.NAIL_POSITIONS.map((item) => [item.value, item.index]),
    [
      ["little", 0],
      ["ring", 1],
      ["middle", 2],
      ["index", 3],
      ["thumb", 4],
    ]
  );
});

test("creates a customer-readable customization summary", () => {
  assert.equal(
    customizationModule.describeNailCustomization({
      shape: "almond",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
    }),
    "Almond · Blush rose · Gloss · No extra art"
  );
});


test("creates a stable design reference for identical product customizations", () => {
  const design = { shape: "almond", color: "#d9a7a0", finish: "gloss", decoration: "none" };
  const first = customizationModule.createNailDesignReferenceId("rose-french", design);
  assert.match(first, /^BBM-[A-Z0-9]{7}$/);
  assert.equal(customizationModule.createNailDesignReferenceId("rose-french", design), first);
  assert.notEqual(customizationModule.createNailDesignReferenceId("velvet-wine", design), first);
});

test("creates a shareable design summary with a reference and concept disclaimer", () => {
  const summary = customizationModule.describeShareableNailDesign("Rose French", "rose-french", {
    shape: "almond", color: "#d9a7a0", finish: "gloss", decoration: "none",
  });
  assert.match(summary, /Beautify by Mansi/);
  assert.match(summary, /Design: Rose French/);
  assert.match(summary, /Reference: BBM-/);
  assert.match(summary, /Almond · Blush rose · Gloss · No extra art/);
  assert.match(summary, /Visual concept only/);
});


test("validates gallery records and rejects malformed collection entries", () => {
  const saved = {
    id: "BBM-1234567-abc",
    name: "Bridal set",
    productId: "rose-french",
    customization: { shape: "almond", color: "#d9a7a0", finish: "gloss", decoration: "none" },
    createdAt: "2026-12-01T12:00:00.000Z",
  };
  assert.equal(customizationModule.isSavedNailDesign(saved), true);
  assert.equal(customizationModule.isSavedNailDesignCollection([saved]), true);
  assert.equal(customizationModule.isSavedNailDesignCollection([]), true);
  assert.equal(customizationModule.isSavedNailDesignCollection([saved, { ...saved, name: "" }]), false);
  assert.equal(customizationModule.isSavedNailDesignCollection(Array(21).fill(saved)), false);
});


test("merges local and cloud galleries by stable reference and keeps the newest twenty", () => {
  const make = (id, name, createdAt, productId = "rose-french") => ({
    id, name, productId, createdAt,
    customization: { shape: "almond", color: "#d9a7a0", finish: "gloss", decoration: "none" },
  });
  const older = make("old", "Old name", "2026-11-01T00:00:00.000Z");
  const newer = make("new", "New name", "2026-12-01T00:00:00.000Z");
  const other = make("other", "Other design", "2026-11-20T00:00:00.000Z", "velvet-wine");
  const merged = customizationModule.mergeSavedNailDesignCollections(
    [older, other],
    [newer]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged.find((item) => item.productId === "rose-french").name, "New name");

  const many = Array.from({ length: 21 }, (_, index) =>
    make("design-" + index, "Design " + index, new Date(2026, 10, index + 1).toISOString(), "product-" + index)
  );
  assert.equal(customizationModule.mergeSavedNailDesignCollections(many, []).length, 20);
});

test("customer design cloud migration enforces owner-only RLS and bounded collections", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/013_customer_nail_design_collections.sql", import.meta.url),
    "utf8"
  );
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /auth\.uid\(\)\) = user_id/i);
  assert.match(migration, /to authenticated/i);
  assert.match(migration, /jsonb_array_length\(designs\) <= 20/i);
  assert.match(migration, /revoke all .* from public, anon/i);
});

test("customer design API uses a verified session and derives ownership server-side", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/customer-designs/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /getCustomerSession\(\)/);
  assert.match(route, /user_id: session\.user\.id/);
  assert.match(route, /supabaseRestAsUser/);
  assert.doesNotMatch(route, /SUPABASE_SERVICE_ROLE_KEY/);
});


test("customer auth recovery endpoint verifies email token hashes server-side and sets HttpOnly cookies", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/customer-account/verify/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /token_hash/);
  assert.match(route, /\/auth\/v1\/verify/);
  assert.match(route, /applyCustomerSessionCookies/);
  assert.match(route, /recovery/);
  assert.doesNotMatch(route, /service_role|SUPABASE_SERVICE_ROLE_KEY/i);
});

test("customer account API supports non-enumerating password recovery and verified password changes", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/customer-account/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /request_recovery/);
  assert.match(route, /recoveryEmailSent/);
  assert.match(route, /customerAuthUpdateUser/);
  assert.match(route, /getCustomerSession\(\)/);
  assert.match(route, /auth\/v1\/recover/);
});

test("password recovery page waits for a verified cookie session and has matching password fields", async () => {
  const page = await readFile(
    new URL("../apps/web/src/app/account/recovery/page.tsx", import.meta.url),
    "utf8"
  );
  assert.match(page, /api\/customer-account/);
  assert.match(page, /update_password/);
  assert.match(page, /confirmPassword/);
  assert.match(page, /passwords do not match/i);
});

test("cloud sync setup guide documents the required Supabase confirmation and recovery templates", async () => {
  const guide = await readFile(
    new URL("../docs/CUSTOMER-DESIGN-CLOUD-SYNC.md", import.meta.url),
    "utf8"
  );
  assert.match(guide, /Confirm signup/);
  assert.match(guide, /Reset password/);
  assert.match(guide, /\.TokenHash/);
  assert.match(guide, /HttpOnly/);
});


test("customer account API supports verified profile updates using user metadata", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/customer-account/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /update_profile/);
  assert.match(route, /customerAuthUpdateUser/);
  assert.match(route, /data: \{ full_name: parsed\.data\.displayName \}/);
  assert.match(route, /getCustomerSession\(\)/);
});

test("customer cloud-design API deletes only the signed-in user's collection", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/customer-designs/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /export async function DELETE/);
  assert.match(route, /getCustomerSession\(\)/);
  assert.match(route, /session\.user\.id/);
  assert.match(route, /supabaseRestAsUser/);
  assert.doesNotMatch(route, /SUPABASE_SERVICE_ROLE_KEY/);
});

test("customer dashboard includes export and distinct local/cloud privacy controls", async () => {
  const component = await readFile(
    new URL("../apps/web/src/components/customer-account-dashboard.tsx", import.meta.url),
    "utf8"
  );
  assert.match(component, /Export account data \(JSON\)/);
  assert.match(component, /Export saved designs \(CSV\)/);
  assert.match(component, /Clear device gallery/);
  assert.match(component, /Delete cloud gallery/);
  assert.match(component, /do not close your Supabase account/);
});


test("customer activity API returns only appointments allowed by the verified customer JWT", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/customer-activity/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /getCustomerSession\(\)/);
  assert.match(route, /customer_user_id/);
  assert.match(route, /session\.user\.id/);
  assert.match(route, /supabaseRestAsUser/);
  assert.match(route, /Cache-Control.*no-store/);
  assert.doesNotMatch(route, /supabaseRestAsServiceRole|SUPABASE_SERVICE_ROLE_KEY/);
});

test("authenticated appointment creation passes the customer JWT so the booking is linked to auth.uid", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/bookings/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /getCustomerSession\(\)/);
  assert.match(route, /supabaseRestAsUser<CreatedBooking\[]>/);
  assert.match(route, /customerSession\.accessToken/);
  assert.match(route, /supabaseRestAsServiceRole<CreatedBooking\[]>/);
});

test("customer activity page accurately discloses unavailable order records and external notifications", async () => {
  const component = await readFile(
    new URL("../apps/web/src/components/customer-activity-dashboard.tsx", import.meta.url),
    "utf8"
  );
  assert.match(component, /Website order requests are saved to your account/);
  assert.match(component, /Email and push notifications are not configured/);
  assert.match(component, /APPOINTMENT HISTORY/i);
  assert.match(component, /status/);
});

test("account activity route is discoverable from customer dashboard", async () => {
  const component = await readFile(
    new URL("../apps/web/src/components/customer-account-dashboard.tsx", import.meta.url),
    "utf8"
  );
  assert.match(component, /\/account\/activity/);
});


test("customer order migration enables account ownership and revokes public direct inserts", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/014_customer_order_management.sql", import.meta.url),
    "utf8"
  );
  assert.match(migration, /customer_user_id uuid references auth\.users/i);
  assert.match(migration, /idempotency_key uuid/i);
  assert.match(migration, /orders_idempotency_key_unique_idx/i);
  assert.match(migration, /Customers read own orders/i);
  assert.match(migration, /customer_user_id = \(select auth\.uid\(\)\)/i);
  assert.match(migration, /revoke insert on public\.orders from anon, authenticated/i);
});

test("customer order API requires a signed-in account and calculates totals from the server catalogue", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/orders/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /getCustomerSession\(\)/);
  assert.match(route, /products\.find/);
  assert.match(route, /product\.price/);
  assert.match(route, /lineTotal/);
  assert.match(route, /idempotencyKey/);
  assert.match(route, /supabaseRestAsServiceRole/);
  assert.match(route, /CUSTOMER_AUTH_REQUIRED/);
  assert.doesNotMatch(route, /payload\.total|payload\.subtotal/);
});

test("customer order history uses the authenticated user's RLS context", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/orders/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /supabaseRestAsUser/);
  assert.match(route, /customer_user_id/);
  assert.match(route, /session\.accessToken/);
  assert.doesNotMatch(route, /supabaseRestAsServiceRole<unknown\[]>/);
});

test("staff order API is manager-only and validates forward-only status transitions", async () => {
  const listRoute = await readFile(
    new URL("../apps/web/src/app/api/staff/orders/route.ts", import.meta.url),
    "utf8"
  );
  const detailRoute = await readFile(
    new URL("../apps/web/src/app/api/staff/orders/[id]/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(listRoute, /requireAppointmentManager/);
  assert.match(detailRoute, /requireAppointmentManager/);
  assert.match(detailRoute, /transitions/);
  assert.match(detailRoute, /ORDER_STATUS_TRANSITION_NOT_ALLOWED/);
  assert.match(detailRoute, /order_status=eq/);
});

test("customer checkout saves orders through the API instead of WhatsApp-only enquiries", async () => {
  const page = await readFile(
    new URL("../apps/web/src/app/cart/page.tsx", import.meta.url),
    "utf8"
  );
  assert.match(page, /fetch\("\/api\/orders"/);
  assert.match(page, /Submit order request/);
  assert.match(page, /Sign in to continue/);
  assert.doesNotMatch(page, /wa\.me\//);
});

test("customer and staff order dashboards expose saved orders and the status workflow", async () => {
  const customerPage = await readFile(
    new URL("../apps/web/src/components/customer-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  const staffPage = await readFile(
    new URL("../apps/web/src/components/staff-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  assert.match(customerPage, /order_status/);
  assert.match(customerPage, /reference/);
  assert.match(staffPage, /Studio order queue/);
  assert.match(staffPage, /nextStatuses/);
  assert.match(staffPage, /orderStatus/);
});


test("order rate-limit scope is explicitly permitted by the shared limiter type and migration", async () => {
  const security = await readFile(
    new URL("../apps/web/src/lib/public-api-security.ts", import.meta.url),
    "utf8"
  );
  const migration = await readFile(
    new URL("../supabase/migrations/014_customer_order_management.sql", import.meta.url),
    "utf8"
  );
  assert.match(security, /customer_order_create/);
  assert.match(migration, /customer_order_create/);
  assert.ok(migration.includes("create or replace function public.consume_api_rate_limit"));
});

test("successful order submission retains a visible order reference after clearing the bag", async () => {
  const page = await readFile(
    new URL("../apps/web/src/app/cart/page.tsx", import.meta.url),
    "utf8"
  );
  assert.ok(page.includes("orderReference ? ("));
  assert.match(page, /ORDER REQUEST SAVED/);
  assert.ok(page.includes("/account/orders"));
});

test("customer order status event migration records inserts and actual status changes with owner-only reads", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/015_customer_order_status_events.sql", import.meta.url),
    "utf8"
  );
  assert.match(migration, /create table if not exists public.order_status_events/i);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /Customers read own order status events/i);
  assert.match(migration, /revoke insert, update, delete on public.order_status_events from authenticated/i);
  assert.match(migration, /security definer/i);
  assert.match(migration, /after insert or update of order_status on public.orders/i);
  assert.match(migration, /new.order_status is distinct from old.order_status/i);
  assert.match(migration, /status_snapshot/i);
});

test("customer order API embeds status events in chronological order within the customer RLS query", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/orders/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /order_status_events\(id,status,event_type,created_at,read_at\)/);
  assert.match(route, /order_status_events\.order/);
  assert.match(route, /supabaseRestAsUser/);
  assert.match(route, /session\.accessToken/);
});

test("customer order history displays database-recorded order status updates", async () => {
  const component = await readFile(
    new URL("../apps/web/src/components/customer-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  assert.match(component, /OrderStatusEvent/);
  assert.match(component, /ORDER UPDATES/);
  assert.match(component, /order_status_events/);
  assert.match(component, /statusTitles/);
  assert.match(component, /dateTime=\{event\.created_at\}/);
});


test("migration 016 adds private unread state and marks only baseline snapshots read", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/016_customer_order_notification_read_state.sql", import.meta.url),
    "utf8"
  );
  assert.match(migration, /add column if not exists read_at timestamptz/i);
  assert.match(migration, /where event_type = 'status_snapshot' and read_at is null/i);
  assert.match(migration, /where read_at is null/i);
  assert.match(migration, /customer_user_id, created_at desc/i);
});

test("mark-all-read API verifies same-origin customer session and scopes updates to that customer", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/orders/notifications/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /request\.headers\.get\("origin"\)/);
  assert.match(route, /getCustomerSession\(\)/);
  assert.match(route, /session\.user\.id/);
  assert.match(route, /customer_user_id: "eq\." \+ session\.user\.id/);
  assert.match(route, /read_at: "is\.null"/);
  assert.match(route, /method: "PATCH"/);
  assert.match(route, /body: JSON\.stringify\(\{ read_at: readAt \}\)/);
  assert.match(route, /bodySchema/);
});

test("customer orders show unread update count and mark-read action", async () => {
  const component = await readFile(
    new URL("../apps/web/src/components/customer-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  const orderApi = await readFile(
    new URL("../apps/web/src/app/api/orders/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(orderApi, /order_status_events\(id,status,event_type,created_at,read_at\)/);
  assert.match(component, /unreadCount/);
  assert.match(component, /Mark all as read/);
  assert.match(component, /styles\.unreadEvent/);
  assert.match(component, /fetch\("\/api\/orders\/notifications"/);
});

test("migration 017 adds delivery tracking fields and keeps delivery state separate from order payment", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/017_order_delivery_tracking.sql", import.meta.url),
    "utf8"
  );
  assert.match(migration, /add column if not exists delivery_status/i);
  assert.match(migration, /courier_name/);
  assert.match(migration, /tracking_reference/);
  assert.match(migration, /tracking_url/);
  assert.match(migration, /dispatched_at/);
  assert.match(migration, /delivered_at/);
  assert.match(migration, /delivery_status in \('not_applicable','pending','dispatched','delivered'\)/);
});

test("delivery tracking API is manager-only, delivery-only and forward-only", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/staff/orders/[id]/tracking/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /requireAppointmentManager/);
  assert.match(route, /fulfilment_type !== "delivery"/);
  assert.match(route, /deliveryStatus/);
  assert.match(route, /current\.delivery_status === "delivered"/);
  assert.match(route, /DELIVERY_TRANSITION_NOT_ALLOWED/);
  assert.match(route, /COURIER_AND_TRACKING_REFERENCE_REQUIRED/);
  assert.match(route, /https:/);
  assert.match(route, /delivery_status=eq/);
});

test("customer and staff order queues expose delivery status and tracking details", async () => {
  const customerApi = await readFile(
    new URL("../apps/web/src/app/api/orders/route.ts", import.meta.url),
    "utf8"
  );
  const staffApi = await readFile(
    new URL("../apps/web/src/app/api/staff/orders/route.ts", import.meta.url),
    "utf8"
  );
  const customerUi = await readFile(
    new URL("../apps/web/src/components/customer-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  const staffUi = await readFile(
    new URL("../apps/web/src/components/staff-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  assert.match(customerApi, /delivery_status,courier_name,tracking_reference,tracking_url,dispatched_at,delivered_at/);
  assert.match(staffApi, /delivery_status,courier_name,tracking_reference,tracking_url,dispatched_at,delivered_at/);
  assert.match(customerUi, /DELIVERY TRACKING/);
  assert.match(customerUi, /Track parcel with courier/);
  assert.match(staffUi, /Save delivery details/);
  assert.match(staffUi, /\/tracking/);
});


test("Shiprocket delivery hand-off defaults the courier and documents that AWBs remain manually sourced", async () => {
  const staffUi = await readFile(
    new URL("../apps/web/src/components/staff-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  const guide = await readFile(
    new URL("../docs/CUSTOMER-DESIGN-CLOUD-SYNC.md", import.meta.url),
    "utf8"
  );
  assert.match(staffUi, /defaultValue=\{order\.courier_name \|\| "Shiprocket"\}/);
  assert.match(staffUi, /book the shipment in Shiprocket first/i);
  assert.match(staffUi, /does not create labels or receive automatic carrier scans yet/i);
  assert.match(guide, /Shiprocket courier hand-off/i);
  assert.match(guide, /does not create Shiprocket shipments/i);
  assert.match(guide, /delivery address as one free-text field/i);
  assert.match(guide, /Never put Shiprocket credentials in browser code/i);
});


test("migration 018 adds validated structured Indian delivery and complete parcel measurement fields", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/018_shiprocket_shipment_preparation.sql", import.meta.url),
    "utf8"
  );
  assert.match(migration, /delivery_address_line1/);
  assert.match(migration, /delivery_city/);
  assert.match(migration, /delivery_state/);
  assert.ok(migration.includes("delivery_postal_code = '' or delivery_postal_code ~ '^[0-9]{6}$'"));
  assert.match(migration, /parcel_weight_grams/);
  assert.match(migration, /parcel_length_cm/);
  assert.match(migration, /parcel_width_cm/);
  assert.match(migration, /parcel_height_cm/);
  assert.match(migration, /orders_parcel_measurements_complete_check/);
});

test("customer checkout captures structured delivery address and sends it to the server", async () => {
  const page = await readFile(
    new URL("../apps/web/src/app/cart/page.tsx", import.meta.url),
    "utf8"
  );
  const route = await readFile(
    new URL("../apps/web/src/app/api/orders/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(page, /delivery-address-line1/);
  assert.match(page, /delivery-city/);
  assert.match(page, /delivery-state/);
  assert.match(page, /delivery-postal-code/);
  assert.match(page, /deliveryPostalCode/);
  assert.ok(route.includes("deliveryPostalCode: z.string().regex(/^[0-9]{6}$/).optional()"));
  assert.match(route, /delivery_address_line1: parsed\.data\.deliveryAddressLine1/);
  assert.match(route, /delivery_country: "India"/);
});

test("parcel measurement endpoint is manager-only, validates packed dimensions and blocks cancelled or pickup orders", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/staff/orders/[id]/parcel/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /requireAppointmentManager/);
  assert.match(route, /weightGrams: z\.number\(\)\.int\(\)\.min\(1\)\.max\(30000\)/);
  assert.match(route, /lengthCm: z\.number\(\)\.min\(1\)\.max\(120\)/);
  assert.match(route, /fulfilment_type !== "delivery"/);
  assert.match(route, /order_status === "Cancelled"/);
  assert.match(route, /method: "PATCH"/);
});

test("staff queue records parcel measurements while customer order history only exposes the delivery destination", async () => {
  const staffUi = await readFile(
    new URL("../apps/web/src/components/staff-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  const staffApi = await readFile(
    new URL("../apps/web/src/app/api/staff/orders/route.ts", import.meta.url),
    "utf8"
  );
  const customerUi = await readFile(
    new URL("../apps/web/src/components/customer-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  const customerApi = await readFile(
    new URL("../apps/web/src/app/api/orders/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(staffUi, /SHIPMENT PACKAGE DETAILS/);
  assert.match(staffUi, /Save package details/);
  assert.match(staffApi, /parcel_weight_grams,parcel_length_cm,parcel_width_cm,parcel_height_cm/);
  assert.match(customerUi, /Delivery address:/);
  assert.match(customerApi, /delivery_address_line1,delivery_address_line2,delivery_city,delivery_state,delivery_postal_code/);
  assert.doesNotMatch(customerApi, /parcel_weight_grams/);
});


test("Shiprocket readiness route is manager-only and checks address, parcel and delivery-state prerequisites without calling a carrier", async () => {
  const route = await readFile(
    new URL("../apps/web/src/app/api/staff/orders/[id]/shiprocket-readiness/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(route, /requireAppointmentManager/);
  assert.match(route, /delivery_status !== "pending"/);
  assert.match(route, /getShipmentDataBlockers\\(order\\)/);
  const readinessValidator = await readFile(
    new URL("../apps/web/src/lib/shipping/readiness.ts", import.meta.url),
    "utf8"
  );
  assert.match(readinessValidator, /delivery_postal_code/);
  assert.match(readinessValidator, /parcel_weight_grams/);
  assert.match(route, /parcel_weight_grams/);
  assert.match(route, /tracking_reference/);
  assert.match(route, /tracking reference is already recorded/i);
  assert.match(route, /parcel_length_cm/);
  assert.match(route, /readyForManualBooking/);
  assert.match(route, /apiBookingEnabled: false/);
  assert.doesNotMatch(route, /SHIPROCKET_API|fetch\(/);
});

test("staff orders page labels readiness as manual-only and does not expose a book-shipment action", async () => {
  const staffUi = await readFile(
    new URL("../apps/web/src/components/staff-orders-dashboard.tsx", import.meta.url),
    "utf8"
  );
  const guide = await readFile(
    new URL("../docs/CUSTOMER-DESIGN-CLOUD-SYNC.md", import.meta.url),
    "utf8"
  );
  assert.match(staffUi, /SHIPROCKET BOOKING READINESS/);
  assert.match(staffUi, /Check shipment readiness/);
  assert.match(staffUi, /API booking is disabled/);
  assert.match(guide, /Shiprocket booking readiness gate/);
});
