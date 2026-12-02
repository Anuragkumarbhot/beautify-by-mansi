import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readLimitedJsonBody } from "@/lib/public-api-security";
import { applyCustomerSessionCookies, getCustomerSession } from "@/lib/customer-session";
import { supabaseRestAsServiceRole } from "@/lib/supabase-rest";

const bodySchema = z.object({ action: z.literal("mark_all_read") }).strict();
const MAX_BODY_BYTES = 1024;

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  let sameOrigin = false;
  try {
    sameOrigin = Boolean(origin) && new URL(origin!).origin === request.nextUrl.origin;
  } catch {
    sameOrigin = false;
  }
  if (!sameOrigin) return NextResponse.json({ error: "INVALID_REQUEST_ORIGIN" }, { status: 403 });

  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "JSON_CONTENT_TYPE_REQUIRED" }, { status: 415 });
  }
  const limitedBody = await readLimitedJsonBody(request, MAX_BODY_BYTES);
  if (!limitedBody.ok) {
    return NextResponse.json({ error: limitedBody.error }, { status: limitedBody.status });
  }
  const parsed = bodySchema.safeParse(limitedBody.value);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_NOTIFICATION_ACTION" }, { status: 400 });
  }

  try {
    const session = await getCustomerSession();
    if (!session) {
      return NextResponse.json({ error: "CUSTOMER_AUTH_REQUIRED" }, {
        status: 401, headers: { "Cache-Control": "no-store" },
      });
    }

    const query = new URLSearchParams({
      select: "id",
      customer_user_id: "eq." + session.user.id,
      read_at: "is.null",
    });
    const readAt = new Date().toISOString();
    const updated = await supabaseRestAsServiceRole<Array<{ id: string }>>(
      "/rest/v1/order_status_events?" + query.toString(),
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ read_at: readAt }),
      }
    );
    const response = NextResponse.json({
      updatedCount: Array.isArray(updated) ? updated.length : 0,
      readAt,
    }, { headers: { "Cache-Control": "no-store" } });
    if (session.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
    return response;
  } catch {
    return NextResponse.json({ error: "ORDER_NOTIFICATIONS_UNAVAILABLE" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}
