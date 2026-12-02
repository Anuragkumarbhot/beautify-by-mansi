import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isManagerResponse, requireAppointmentManager } from "@/lib/staff-api";
import { supabaseRestAsServiceRole } from "@/lib/supabase-rest";

const idSchema = z.string().uuid();
const schema = z.object({
  deliveryStatus: z.enum(["pending", "dispatched", "delivered"]),
  courierName: z.string().trim().max(80).optional().default(""),
  trackingReference: z.string().trim().max(120).optional().default(""),
  trackingUrl: z.string().trim().max(500).optional().default("")
    .refine(value => {
      if (!value) return true;
      try { return new URL(value).protocol === "https:"; } catch { return false; }
    }, "Tracking links must be valid HTTPS URLs."),
}).strict();

type DeliveryStatus = "not_applicable" | "pending" | "dispatched" | "delivered";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const manager = await requireAppointmentManager(request);
  if (isManagerResponse(manager)) return manager;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "INVALID_ORDER_ID" }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({
    error: "INVALID_DELIVERY_DETAILS",
    details: parsed.error.flatten().fieldErrors,
  }, { status: 400 });

  const filter = "/rest/v1/orders?id=eq." + encodeURIComponent(id);
  try {
    const existing = await supabaseRestAsServiceRole<Array<{
      fulfilment_type: string;
      delivery_status: DeliveryStatus;
      dispatched_at: string | null;
    }>>(filter + "&select=fulfilment_type,delivery_status,dispatched_at");
    if (!existing[0]) return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });
    const current = existing[0];

    if (current.fulfilment_type !== "delivery" || current.delivery_status === "not_applicable") {
      return NextResponse.json({ error: "DELIVERY_TRACKING_NOT_APPLICABLE" }, { status: 409 });
    }
    if (current.delivery_status === "delivered") {
      return NextResponse.json({ error: "DELIVERY_ALREADY_COMPLETED" }, { status: 409 });
    }
    if (current.delivery_status === "pending" && parsed.data.deliveryStatus === "delivered") {
      return NextResponse.json({ error: "DELIVERY_TRANSITION_NOT_ALLOWED" }, { status: 409 });
    }
    if (current.delivery_status === "dispatched" && parsed.data.deliveryStatus === "pending") {
      return NextResponse.json({ error: "DELIVERY_TRANSITION_NOT_ALLOWED" }, { status: 409 });
    }
    if (parsed.data.deliveryStatus === "dispatched" &&
      (!parsed.data.courierName || !parsed.data.trackingReference)) {
      return NextResponse.json({ error: "COURIER_AND_TRACKING_REFERENCE_REQUIRED" }, { status: 400 });
    }

    const now = new Date().toISOString();
    const updateBody = {
      delivery_status: parsed.data.deliveryStatus,
      courier_name: parsed.data.courierName,
      tracking_reference: parsed.data.trackingReference,
      tracking_url: parsed.data.trackingUrl,
      dispatched_at: parsed.data.deliveryStatus === "dispatched"
        ? current.dispatched_at ?? now
        : current.dispatched_at,
      delivered_at: parsed.data.deliveryStatus === "delivered" ? now : null,
    };
    const updated = await supabaseRestAsServiceRole<Array<{
      id: string;
      reference: string;
      delivery_status: DeliveryStatus;
      courier_name: string;
      tracking_reference: string;
      tracking_url: string;
      dispatched_at: string | null;
      delivered_at: string | null;
    }>>(
      filter + "&delivery_status=eq." + encodeURIComponent(current.delivery_status) +
        "&select=id,reference,delivery_status,courier_name,tracking_reference,tracking_url,dispatched_at,delivered_at",
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(updateBody),
      }
    );
    if (!updated[0]) return NextResponse.json({ error: "DELIVERY_STATUS_CONFLICT" }, { status: 409 });
    return NextResponse.json({ order: updated[0] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "DELIVERY_TRACKING_UPDATE_FAILED" }, { status: 503 });
  }
}
