import { NextRequest, NextResponse } from "next/server";
import { getStaffSessionFromCookies } from "@/lib/staff-session";

type StaffMembershipRole = "owner" | "manager" | "staff";

export type AppointmentStaffContext = {
  accessToken: string;
  userId: string;
  role: StaffMembershipRole;
};

export type AppointmentManagerContext = AppointmentStaffContext & {
  role: "owner" | "manager";
};

function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === request.nextUrl.origin; } catch { return false; }
}

export async function requireAppointmentStaff(
  request: NextRequest
): Promise<AppointmentStaffContext | NextResponse> {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase()) && !isSameOrigin(request)) {
    return NextResponse.json({ error: "INVALID_REQUEST_ORIGIN" }, {
      status: 403,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  try {
    const session = await getStaffSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "AUTH_REQUIRED" }, {
        status: 401,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    return {
      accessToken: session.accessToken,
      userId: session.user.id,
      role: session.role,
    };
  } catch {
    return NextResponse.json({ error: "AUTH_REQUIRED" }, {
      status: 401,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
}

export async function requireAppointmentManager(
  request: NextRequest
): Promise<AppointmentManagerContext | NextResponse> {
  const staff = await requireAppointmentStaff(request);
  if (isStaffResponse(staff)) return staff;
  if (staff.role !== "owner" && staff.role !== "manager") {
    return NextResponse.json({ error: "MANAGER_ACCESS_REQUIRED" }, { status: 403 });
  }
  return { ...staff, role: staff.role };
}

export function isStaffResponse(
  value: AppointmentStaffContext | NextResponse
): value is NextResponse {
  return value instanceof NextResponse;
}

export function isManagerResponse(
  value: AppointmentManagerContext | NextResponse
): value is NextResponse {
  return value instanceof NextResponse;
}
