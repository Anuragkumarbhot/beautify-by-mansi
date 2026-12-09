import { NextResponse } from "next/server";
import { getStaffSessionFromCookies } from "@/lib/staff-session";

export async function GET() {
  try {
    const session = await getStaffSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "AUTH_REQUIRED" }, {
        status: 401,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    return NextResponse.json({
      user: { id: session.user.id, email: session.user.email ?? "" },
      role: session.role,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "STAFF_SESSION_UNAVAILABLE" }, {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
}
