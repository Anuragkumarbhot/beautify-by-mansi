import { NextRequest, NextResponse } from "next/server";
import { isManagerResponse, requireAppointmentManager } from "@/lib/staff-api";
import { supabaseRestAsServiceRole } from "@/lib/supabase-rest";

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ShipmentOrder = {
  fulfilment_type: string;
  order_status: string;
  delivery_status: string;
  delivery_address_line1: string;
  delivery_city: string;
  delivery_state: string;
  delivery_postal_code: string;
  delivery_country: string;
  parcel_weight_grams: number | null;
  parcel_length_cm: number | string | null;
  parcel_width_cm: number | string | null;
  parcel_height_cm: number | string | null;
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
      "&select=fulfilment_type,order_status,delivery_status,delivery_address_line1,delivery_city,delivery_state,delivery_postal_code,delivery_country,parcel_weight_grams,parcel_length_cm,parcel_width_cm,parcel_height_cm,tracking_reference&limit=1"
    );
    const order = rows[0];
    if (!order) return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });

    const blockers: string[] = [];
    if (order.fulfilment_type !== "delivery") blockers.push("This order is not a home-delivery order.");
    if (order.order_status === "Cancelled") blockers.push("The order is cancelled.");
    if (order.delivery_status !== "pending") blockers.push("The delivery is no longer in Pending dispatch state.");
    if (order.tracking_reference.trim()) blockers.push("A tracking reference is already recorded; check the existing shipment before creating another.");
    if (order.delivery_address_line1.trim().length < 5) blockers.push("Address line 1 is missing or too short.");
    if (!order.delivery_city.trim()) blockers.push("City is missing.");
    if (!order.delivery_state.trim()) blockers.push("State is missing.");
    if (!/^[0-9]{6}$/.test(order.delivery_postal_code)) blockers.push("A valid six-digit Indian PIN code is missing.");
    if (order.delivery_country !== "India") blockers.push("Destination country must be India.");
    if (!Number.isInteger(order.parcel_weight_grams) || (order.parcel_weight_grams ?? 0) < 1) {
      blockers.push("Packed parcel weight has not been recorded.");
    }
    const dimensions = [order.parcel_length_cm, order.parcel_width_cm, order.parcel_height_cm]
      .map(value => Number(value));
    if (dimensions.some(value => !Number.isFinite(value) || value < 1)) {
      blockers.push("All three packed outer dimensions must be recorded.");
    }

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
