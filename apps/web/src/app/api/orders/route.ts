import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enforcePublicRateLimit, readLimitedJsonBody } from "@/lib/public-api-security";
import { applyCustomerSessionCookies, getCustomerSession } from "@/lib/customer-session";
import { isNailCustomization } from "@/features/catalogue/nail-customization";
import { products } from "@/features/catalogue/products";
import { supabaseRestAsServiceRole, supabaseRestAsUser } from "@/lib/supabase-rest";

const MAX_ORDER_BODY_BYTES = 32 * 1024;
const itemSchema = z.object({
  productId: z.string().trim().min(1).max(80),
  size: z.string().trim().min(1).max(40),
  sizingNotes: z.string().max(200).optional(),
  quantity: z.number().int().min(1).max(10),
  customization: z.unknown().optional(),
}).strict();

const orderSchema = z.object({
  idempotencyKey: z.string().uuid(),
  customerName: z.string().trim().min(1).max(80),
  customerPhone: z.string().trim().min(10).max(20).refine(value =>
    Array.from(value).filter(character => character >= "0" && character <= "9").length >= 10 &&
    Array.from(value).filter(character => character >= "0" && character <= "9").length <= 15
  ),
  fulfilmentType: z.enum(["delivery", "studio"]),
  deliveryAddressLine1: z.string().trim().min(5).max(160).optional(),
  deliveryAddressLine2: z.string().trim().max(160).optional(),
  deliveryCity: z.string().trim().min(2).max(80).optional(),
  deliveryState: z.string().trim().min(2).max(80).optional(),
  deliveryPostalCode: z.string().regex(/^[0-9]{6}$/).optional(),
  customerNotes: z.string().trim().max(1000).optional(),
  items: z.array(itemSchema).min(1).max(30),
}).strict().superRefine((value, context) => {
  const addressFields = [
    value.deliveryAddressLine1,
    value.deliveryAddressLine2,
    value.deliveryCity,
    value.deliveryState,
    value.deliveryPostalCode,
  ];
  if (value.fulfilmentType === "delivery" && (
    !value.deliveryAddressLine1 || !value.deliveryCity || !value.deliveryState || !value.deliveryPostalCode
  )) {
    context.addIssue({ code: "custom", path: ["deliveryAddressLine1"], message: "Complete street, city, state and six-digit PIN code are required for delivery." });
  }
  if (value.fulfilmentType === "studio" && addressFields.some(field => Boolean(field?.trim()))) {
    context.addIssue({ code: "custom", path: ["deliveryAddressLine1"], message: "Delivery address fields are only valid for home delivery." });
  }
});

type StoredOrder = {
  id: string;
  reference: string;
  created_at: string;
  order_status: string;
  payment_status: string;
  subtotal: number;
  total: number;
  currency: string;
};

async function findIdempotentOrder(userId: string, key: string) {
  const query = new URLSearchParams({
    select: "id,reference,created_at,order_status,payment_status,subtotal,total,currency",
    customer_user_id: "eq." + userId,
    idempotency_key: "eq." + key,
    limit: "1",
  });
  const rows = await supabaseRestAsServiceRole<StoredOrder[]>("/rest/v1/orders?" + query.toString());
  return rows[0] ?? null;
}

export async function GET() {
  try {
    const session = await getCustomerSession();
    if (!session) return NextResponse.json({ error: "CUSTOMER_AUTH_REQUIRED" }, {
      status: 401, headers: { "Cache-Control": "no-store" },
    });
    const query = new URLSearchParams({
      select: "id,reference,created_at,updated_at,order_type,items,subtotal,discount,total,currency,fulfilment_type,delivery_address,delivery_address_line1,delivery_address_line2,delivery_city,delivery_state,delivery_postal_code,delivery_country,customer_notes,order_status,payment_status,delivery_status,courier_name,tracking_reference,tracking_url,dispatched_at,delivered_at,order_status_events(id,status,event_type,created_at,read_at)",
      customer_user_id: "eq." + session.user.id,
      order: "created_at.desc",
      "order_status_events.order": "created_at.asc",
      limit: "100",
    });
    const rows = await supabaseRestAsUser<unknown[]>("/rest/v1/orders?" + query.toString(), session.accessToken);
    const response = NextResponse.json({ orders: Array.isArray(rows) ? rows : [] }, {
      headers: { "Cache-Control": "no-store" },
    });
    if (session.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
    return response;
  } catch {
    return NextResponse.json({ error: "CUSTOMER_ORDERS_UNAVAILABLE" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  let sameOrigin = false;
  try { sameOrigin = Boolean(origin) && new URL(origin!).origin === request.nextUrl.origin; } catch { sameOrigin = false; }
  if (!sameOrigin) return NextResponse.json({ error: "INVALID_REQUEST_ORIGIN" }, { status: 403 });

  const rateLimit = await enforcePublicRateLimit(request, "customer_order_create", 5, 600);
  if (rateLimit) return rateLimit;
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "JSON_CONTENT_TYPE_REQUIRED" }, { status: 415 });
  }
  const limitedBody = await readLimitedJsonBody(request, MAX_ORDER_BODY_BYTES);
  if (!limitedBody.ok) return NextResponse.json({ error: limitedBody.error }, { status: limitedBody.status });
  const parsed = orderSchema.safeParse(limitedBody.value);
  if (!parsed.success) return NextResponse.json({
    error: "INVALID_ORDER_DETAILS",
    details: parsed.error.flatten().fieldErrors,
  }, { status: 400 });

  try {
    const session = await getCustomerSession();
    if (!session) return NextResponse.json({ error: "CUSTOMER_AUTH_REQUIRED" }, { status: 401 });

    const existing = await findIdempotentOrder(session.user.id, parsed.data.idempotencyKey);
    if (existing) {
      const response = NextResponse.json({ order: existing, repeatedRequest: true }, {
        headers: { "Cache-Control": "no-store" },
      });
      if (session.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
      return response;
    }

    const items = parsed.data.items.map(item => {
      const product = products.find(candidate => candidate.id === item.productId);
      if (!product) throw new Error("PRODUCT_NOT_AVAILABLE");
      if (item.customization !== undefined && !isNailCustomization(item.customization)) {
        throw new Error("INVALID_CUSTOMIZATION");
      }
      const lineTotal = product.price * item.quantity;
      return {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        size: item.size,
        sizingNotes: item.sizingNotes?.trim() ?? "",
        quantity: item.quantity,
        unitPrice: product.price,
        lineTotal,
        customization: item.customization ?? null,
      };
    });
    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    if (!Number.isSafeInteger(subtotal) || subtotal < 1 || subtotal > 1000000) {
      return NextResponse.json({ error: "ORDER_TOTAL_OUT_OF_RANGE" }, { status: 400 });
    }

    const insert = {
      idempotency_key: parsed.data.idempotencyKey,
      customer_user_id: session.user.id,
      customer_name: parsed.data.customerName,
      customer_phone: parsed.data.customerPhone,
      customer_email: session.user.email ?? "",
      order_type: "nail_product",
      items,
      subtotal,
      discount: 0,
      total: subtotal,
      currency: "INR",
      fulfilment_type: parsed.data.fulfilmentType,
      delivery_address_line1: parsed.data.deliveryAddressLine1?.trim() ?? "",
      delivery_address_line2: parsed.data.deliveryAddressLine2?.trim() ?? "",
      delivery_city: parsed.data.deliveryCity?.trim() ?? "",
      delivery_state: parsed.data.deliveryState?.trim() ?? "",
      delivery_postal_code: parsed.data.deliveryPostalCode ?? "",
      delivery_country: "India",
      delivery_address: parsed.data.fulfilmentType === "delivery"
        ? [
          parsed.data.deliveryAddressLine1?.trim(),
          parsed.data.deliveryAddressLine2?.trim(),
          [parsed.data.deliveryCity?.trim(), parsed.data.deliveryState?.trim(), parsed.data.deliveryPostalCode].filter(Boolean).join(", "),
          "India",
        ].filter(Boolean).join(", ")
        : "",
      customer_notes: parsed.data.customerNotes ?? "",
      order_status: "New",
      payment_status: "Not Started",
      payment_provider: "none",
      payment_reference: "",
      source: "website",
    };

    try {
      const rows = await supabaseRestAsServiceRole<StoredOrder[]>("/rest/v1/orders", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(insert),
      });
      if (!rows[0]) throw new Error("ORDER_CONFIRMATION_MISSING");
      const response = NextResponse.json({ order: rows[0], repeatedRequest: false }, {
        status: 201, headers: { "Cache-Control": "no-store" },
      });
      if (session.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
      return response;
    } catch (insertError) {
      const retry = await findIdempotentOrder(session.user.id, parsed.data.idempotencyKey).catch(() => null);
      if (retry) {
        const response = NextResponse.json({ order: retry, repeatedRequest: true }, {
          headers: { "Cache-Control": "no-store" },
        });
        if (session.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
        return response;
      }
      throw insertError;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "PRODUCT_NOT_AVAILABLE" || message === "INVALID_CUSTOMIZATION") {
      return NextResponse.json({ error: message }, { status: 422 });
    }
    return NextResponse.json({ error: "ORDER_CREATION_FAILED" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}
