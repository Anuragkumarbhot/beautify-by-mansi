import { NextRequest, NextResponse } from "next/server";
import { isManagerResponse, requireAppointmentManager } from "@/lib/staff-api";
import { supabaseRestAsServiceRole } from "@/lib/supabase-rest";
import { getShipmentDataBlockers, type ShipmentReadinessData } from "@/lib/shipping/readiness";

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ShipmentOrder = ShipmentReadinessData & {
  order_status: string;
  delivery_status: string;
  tracking_reference: string;
};

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const manager = await requireAppointmentManager(_request);
  if (isManagerResponse(manager)) return manager;

  const { id } = await context.params;
  if (!idPattern.test(id)) {
    return NextResponse.json({ error: "INVALID_ORDER_ID" }, { status: 400 });
  }

  try {
    const rows = await supabaseRestAsServiceRole<ShipmentOrder[]>(
      "/rest/v1/orders?id=eq." + encodeURIComponent(id) +
      "&select=fulfilment_type,order_status,delivery_status,customer_name,customer_phone,delivery_address_line1,delivery_city,delivery_state,delivery_postal_code,delivery_country,parcel_weight_grams,parcel_length_cm,parcel_width_cm,parcel_height_cm,tracking_reference&limit=1"
    );
    const order = rows[0];
    if (!order) return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });

    const blockers = getShipmentDataBlockers(order);
    if (order.order_status === "Cancelled") blockers.push("The order is cancelled.");
    if (order.delivery_status !== "pending") blockers.push("The delivery is no longer in Pending dispatch state.");
    if (order.tracking_reference.trim()) blockers.push("A tracking reference is already recorded; check the existing shipment before creating another.");

    return NextResponse.json({
      readiness: {
        readyForManualBooking: blockers.length === 0,
        blockers,
        integrationMode: "manual_only",
        apiBookingEnabled: false,
        note: "Readiness checks only. This endpoint does not contact Shiprocket or create a shipment.",
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "SHIPMENT_READINESS_UNAVAILABLE" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}
