import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { signInStaff, setStaffSessionCookies } from "@/lib/staff-session";

const schema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
}).strict();

function hasSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === request.nextUrl.origin; } catch { return false; }
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "INVALID_REQUEST_ORIGIN" }, { status: 403 });
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "JSON_CONTENT_TYPE_REQUIRED" }, { status: 415 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 400 });
  }

  try {
    const result = await signInStaff(parsed.data.email, parsed.data.password);
    const response = NextResponse.json({
      user: { id: result.user.id, email: result.user.email ?? "" },
      role: result.role,
    }, { headers: { "Cache-Control": "private, no-store" } });
    setStaffSessionCookies(response, result.session);
    return response;
  } catch (error) {
    const denied = error instanceof Error && error.message === "STAFF_ACCESS_REQUIRED";
    return NextResponse.json(
      { error: denied ? "STAFF_ACCESS_REQUIRED" : "STAFF_AUTH_FAILED" },
      { status: denied ? 403 : 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
