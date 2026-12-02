import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isManagerResponse, requireAppointmentManager } from "@/lib/staff-api";
import { supabaseRestAsServiceRole } from "@/lib/supabase-rest";

const idSchema = z.string().uuid();
const statuses = ["New", "Contacted", "Confirmed", "In Progress", "Ready", "Completed", "Cancelled"] as const;
type OrderStatus = typeof statuses[number];
const transitions: Record<OrderStatus, OrderStatus[]> = {
  New: ["Contacted", "Confirmed", "Cancelled"],
  Contacted: ["Confirmed", "Cancelled"],
  Confirmed: ["In Progress", "Cancelled"],
  "In Progress": ["Ready", "Cancelled"],
  Ready: ["Completed", "Cancelled"],
  Completed: [],
  Cancelled: [],
};

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const manager = await requireAppointmentManager(request);
  if (isManagerResponse(manager)) return manager;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "INVALID_ORDER_ID" }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const parsed = z.object({ orderStatus: z.enum(statuses) }).strict().safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_ORDER_STATUS" }, { status: 400 });

  const filter = "/rest/v1/orders?id=eq." + encodeURIComponent(id);
  try {
    const existing = await supabaseRestAsServiceRole<Array<{ order_status: OrderStatus }>>(filter + "&select=order_status");
    if (!existing[0]) return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });
    const current = existing[0].order_status;
    if (!transitions[current]?.includes(parsed.data.orderStatus)) {
      return NextResponse.json({ error: "ORDER_STATUS_TRANSITION_NOT_ALLOWED", currentStatus: current }, { status: 409 });
    }
    const updated = await supabaseRestAsServiceRole<Array<{
      id: string; reference: string; order_status: OrderStatus; updated_at: string;
    }>>(
      filter + "&order_status=eq." + encodeURIComponent(current) + "&select=id,reference,order_status,updated_at",
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ order_status: parsed.data.orderStatus }),
      }
    );
    if (!updated[0]) return NextResponse.json({ error: "ORDER_STATUS_CONFLICT" }, { status: 409 });
    return NextResponse.json({ order: updated[0] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ORDER_STATUS_UPDATE_FAILED" }, { status: 503 });
  }
}
