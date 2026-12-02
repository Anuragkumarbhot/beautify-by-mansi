import { NextResponse } from "next/server";
import { getCustomerSession, applyCustomerSessionCookies } from "@/lib/customer-session";
import { supabaseRestAsUser } from "@/lib/supabase-rest";

export async function GET() {
  try {
    const session = await getCustomerSession();
    if (!session) {
      return NextResponse.json(
        { error: "CUSTOMER_AUTH_REQUIRED" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const query = new URLSearchParams({
      select: "id,reference,event_type,location_type,starts_at,ends_at,status,payment_status,created_at,updated_at,appointment_booking_items(service_name_snapshot,duration_snapshot_minutes,unit_price_snapshot_amount,currency)",
      customer_user_id: "eq." + session.user.id,
      order: "starts_at.desc",
      limit: "100",
    });
    const bookings = await supabaseRestAsUser<unknown[]>(
      "/rest/v1/appointment_bookings?" + query.toString(),
      session.accessToken
    );
    const response = NextResponse.json({
      bookings: Array.isArray(bookings) ? bookings : [],
      ordersAvailable: false,
      orderHistoryMessage: "Press-on orders are currently sent as WhatsApp enquiries and are not saved as website order records.",
      notificationsAvailable: false,
      notificationMessage: "This page shows current appointment statuses. Email and push notifications are not configured.",
    }, { headers: { "Cache-Control": "no-store" } });
    if (session.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
    return response;
  } catch {
    return NextResponse.json(
      { error: "CUSTOMER_ACTIVITY_UNAVAILABLE" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
