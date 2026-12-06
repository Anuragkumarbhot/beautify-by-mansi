import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isManagerResponse, requireAppointmentManager } from "@/lib/staff-api";
import { supabaseRestAsServiceRole } from "@/lib/supabase-rest";
import { getShipmentDataBlockers, type ShipmentReadinessData } from "@/lib/shipping/readiness";

const idSchema = z.string().uuid();
const schema = z.object({
  deliveryStatus: z.enum(["pending", "dispatched", "delivered"]),
  courierName: z.string().trim().max(80).optional(),
  trackingReference: z.string().trim().max(120).optional(),
  trackingUrl: z.string().trim().max(500).optional()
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
    const existing = await supabaseRestAsServiceRole<Array<
      ShipmentReadinessData & {
        order_status: string;
        delivery_status: DeliveryStatus;
        courier_name: string;
        tracking_reference: string;
        tracking_url: string;
        dispatched_at: string | null;
      }
    >>(filter + "&select=fulfilment_type,order_status,delivery_status,customer_name,customer_phone,delivery_address_line1,delivery_city,delivery_state,delivery_postal_code,delivery_country,parcel_weight_grams,parcel_length_cm,parcel_width_cm,parcel_height_cm,courier_name,tracking_reference,tracking_url,dispatched_at");
    if (!existing[0]) return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });
    const current = existing[0];

    if (current.order_status === "Cancelled") {
      return NextResponse.json({ error: "CANCELLED_ORDER_CANNOT_BE_DISPATCHED" }, { status: 409 });
    }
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
    const courierName = parsed.data.courierName?.trim() || current.courier_name.trim();
    const trackingReference = parsed.data.trackingReference?.trim() || current.tracking_reference.trim();
    const trackingUrl = parsed.data.trackingUrl?.trim() || current.tracking_url.trim();

    if (parsed.data.deliveryStatus === "dispatched" && (!courierName || !trackingReference)) {
      return NextResponse.json({ error: "COURIER_AND_TRACKING_REFERENCE_REQUIRED" }, { status: 400 });
    }

    if (current.delivery_status === "pending" && parsed.data.deliveryStatus === "dispatched") {
      const blockers = getShipmentDataBlockers(current);
      if (blockers.length > 0) {
        return NextResponse.json({ error: "SHIPMENT_NOT_READY", blockers }, { status: 409 });
      }
    }

    const now = new Date().toISOString();
    const updateBody = {
      delivery_status: parsed.data.deliveryStatus,
      courier_name: courierName,
      tracking_reference: trackingReference,
      tracking_url: trackingUrl,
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
        "&order_status=neq.Cancelled&select=id,reference,delivery_status,courier_name,tracking_reference,tracking_url,dispatched_at,delivered_at",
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
