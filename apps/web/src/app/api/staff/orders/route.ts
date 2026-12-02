import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isManagerResponse, requireAppointmentManager } from "@/lib/staff-api";
import { supabaseRestAsServiceRole } from "@/lib/supabase-rest";

const statuses = ["New", "Contacted", "Confirmed", "In Progress", "Ready", "Completed", "Cancelled"] as const;

export async function GET(request: NextRequest) {
  const manager = await requireAppointmentManager(request);
  if (isManagerResponse(manager)) return manager;
  const selected = z.enum(["all", ...statuses]).safeParse(request.nextUrl.searchParams.get("status") ?? "all");
  if (!selected.success) return NextResponse.json({ error: "INVALID_ORDER_STATUS_FILTER" }, { status: 400 });

  const query = new URLSearchParams({
    select: "id,reference,created_at,updated_at,customer_name,customer_phone,customer_email,items,subtotal,discount,total,currency,fulfilment_type,delivery_address,delivery_address_line1,delivery_address_line2,delivery_city,delivery_state,delivery_postal_code,delivery_country,parcel_weight_grams,parcel_length_cm,parcel_width_cm,parcel_height_cm,customer_notes,order_status,payment_status,delivery_status,courier_name,tracking_reference,tracking_url,dispatched_at,delivered_at",
    order: "created_at.desc",
    limit: "100",
  });
  if (selected.data !== "all") query.set("order_status", "eq." + selected.data);
  try {
    const orders = await supabaseRestAsServiceRole<unknown[]>("/rest/v1/orders?" + query.toString());
    return NextResponse.json({ orders }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "STAFF_ORDERS_UNAVAILABLE" }, { status: 503 });
  }
}
