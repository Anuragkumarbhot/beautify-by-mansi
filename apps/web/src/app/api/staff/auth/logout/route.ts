import { NextRequest, NextResponse } from "next/server";
import { clearStaffSessionCookies, revokeStaffSession } from "@/lib/staff-session";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  let sameOrigin = false;
  try { sameOrigin = Boolean(origin) && new URL(origin!).origin === request.nextUrl.origin; } catch { sameOrigin = false; }
  if (!sameOrigin) {
    return NextResponse.json({ error: "INVALID_REQUEST_ORIGIN" }, { status: 403 });
  }

  await revokeStaffSession();
  const response = NextResponse.json({ signedOut: true }, {
    headers: { "Cache-Control": "private, no-store" },
  });
  clearStaffSessionCookies(response);
  return response;
}
