import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isManagerResponse, requireAppointmentManager } from "@/lib/staff-api";
import { supabaseRestAsServiceRole } from "@/lib/supabase-rest";

const idSchema = z.string().uuid();
const parcelSchema = z.object({
  weightGrams: z.number().int().min(1).max(30000),
  lengthCm: z.number().min(1).max(120),
  widthCm: z.number().min(1).max(120),
  heightCm: z.number().min(1).max(120),
}).strict().refine(value =>
  [value.lengthCm,value.widthCm,value.heightCm].every(number => Number.isFinite(number) && Math.round(number * 10) === number * 10),
  "Dimensions must use at most one decimal place."
);

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const manager = await requireAppointmentManager(request);
  if (isManagerResponse(manager)) return manager;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: "INVALID_ORDER_ID" }, { status: 400 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const parsed = parcelSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({
    error: "INVALID_PARCEL_DETAILS",
    details: parsed.error.flatten().fieldErrors,
  }, { status: 400 });

  const filter = "/rest/v1/orders?id=eq." + encodeURIComponent(id);
  try {
    const existing = await supabaseRestAsServiceRole<Array<{
      fulfilment_type: string;
      order_status: string;
    }>>(filter + "&select=fulfilment_type,order_status");
    if (!existing[0]) return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });
    if (existing[0].fulfilment_type !== "delivery" || existing[0].order_status === "Cancelled") {
      return NextResponse.json({ error: "PARCEL_PREPARATION_NOT_APPLICABLE" }, { status: 409 });
    }

    const updated = await supabaseRestAsServiceRole<Array<{
      id: string;
      reference: string;
      parcel_weight_grams: number;
      parcel_length_cm: number | string;
      parcel_width_cm: number | string;
      parcel_height_cm: number | string;
    }>>(
      filter + "&fulfilment_type=eq.delivery&order_status=neq.Cancelled&select=id,reference,parcel_weight_grams,parcel_length_cm,parcel_width_cm,parcel_height_cm",
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          parcel_weight_grams: parsed.data.weightGrams,
          parcel_length_cm: parsed.data.lengthCm,
          parcel_width_cm: parsed.data.widthCm,
          parcel_height_cm: parsed.data.heightCm,
        }),
      }
    );
    if (!updated[0]) return NextResponse.json({ error: "ORDER_UPDATE_CONFLICT" }, { status: 409 });
    return NextResponse.json({ order: updated[0] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "PARCEL_DETAILS_UPDATE_FAILED" }, { status: 503 });
  }
}
