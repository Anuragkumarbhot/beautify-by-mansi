import "server-only";

import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { supabaseAuthUser, supabaseRestAsUser, type SupabaseAuthUser } from "@/lib/supabase-rest";

const ACCESS_COOKIE = "bbm_staff_access";
const REFRESH_COOKIE = "bbm_staff_refresh";
const COOKIE_PATH = "/api/staff";
const REFRESH_MAX_AGE = 60 * 60 * 24 * 30;

type SupabaseAuthSession = {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  token_type?: string;
  user?: SupabaseAuthUser;
};

type StaffMembership = {
  role: "owner" | "manager" | "staff";
  is_active: boolean;
};

export type VerifiedStaffSession = {
  user: SupabaseAuthUser;
  accessToken: string;
  role: StaffMembership["role"];
  refreshedSession?: SupabaseAuthSession;
};

function getSupabaseConfig() {
  const env = getPublicEnv();
  const url = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (!url || !key) throw new Error("SUPABASE_NOT_CONFIGURED");
  return { url, key };
}

async function authRequest<T>(
  path: string,
  body?: Record<string, unknown>,
  accessToken?: string
): Promise<T> {
  const { url, key } = getSupabaseConfig();
  const headers = new Headers({ apikey: key });
  if (body) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", "Bearer " + accessToken);

  const response = await fetch(url + path, {
    method: "POST",
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error("STAFF_AUTH_FAILED");
  return (payload ?? {}) as T;
}

export async function verifyStaffAccess(accessToken: string): Promise<{
  user: SupabaseAuthUser;
  role: StaffMembership["role"];
}> {
  const user = await supabaseAuthUser(accessToken);
  const rows = await supabaseRestAsUser<StaffMembership[]>(
    "/rest/v1/appointment_staff_members?select=role,is_active&user_id=eq." +
      encodeURIComponent(user.id),
    accessToken
  );
  const membership = rows[0];
  if (!membership || !membership.is_active ||
      !["owner", "manager", "staff"].includes(membership.role)) {
    throw new Error("STAFF_ACCESS_REQUIRED");
  }
  return { user, role: membership.role };
}

export async function signInStaff(
  email: string,
  password: string
): Promise<{ session: SupabaseAuthSession; user: SupabaseAuthUser; role: StaffMembership["role"] }> {
  const session = await authRequest<SupabaseAuthSession>(
    "/auth/v1/token?grant_type=password",
    { email: email.trim(), password }
  );
  if (!session.access_token || !session.refresh_token) {
    throw new Error("STAFF_AUTH_FAILED");
  }
  const identity = await verifyStaffAccess(session.access_token);
  return { session, ...identity };
}

export function setStaffSessionCookies(response: NextResponse, session: SupabaseAuthSession) {
  const secure = process.env.NODE_ENV === "production";
  response.cookies.set(ACCESS_COOKIE, session.access_token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: Math.max(60, Math.min(session.expires_in ?? 3600, 3600)),
  });
  response.cookies.set(REFRESH_COOKIE, session.refresh_token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: REFRESH_MAX_AGE,
  });
}

export function clearStaffSessionCookies(response: NextResponse) {
  const secure = process.env.NODE_ENV === "production";
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: COOKIE_PATH,
      maxAge: 0,
    });
  }
}

function clearCookieStore(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  const secure = process.env.NODE_ENV === "production";
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    cookieStore.set(name, "", {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: COOKIE_PATH,
      maxAge: 0,
    });
  }
}

export async function getStaffSessionFromCookies(): Promise<VerifiedStaffSession | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value ?? "";
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value ?? "";
  if (!accessToken && !refreshToken) return null;

  if (accessToken) {
    try {
      const identity = await verifyStaffAccess(accessToken);
      return { ...identity, accessToken };
    } catch (error) {
      if (error instanceof Error && error.message === "STAFF_ACCESS_REQUIRED") {
        clearCookieStore(cookieStore);
        return null;
      }
    }
  }
  if (!refreshToken) return null;

  try {
    const refreshedSession = await authRequest<SupabaseAuthSession>(
      "/auth/v1/token?grant_type=refresh_token",
      { refresh_token: refreshToken }
    );
    if (!refreshedSession.access_token || !refreshedSession.refresh_token) {
      throw new Error("STAFF_SESSION_REFRESH_FAILED");
    }
    const identity = await verifyStaffAccess(refreshedSession.access_token);
    const secure = process.env.NODE_ENV === "production";
    cookieStore.set(ACCESS_COOKIE, refreshedSession.access_token, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: COOKIE_PATH,
      maxAge: Math.max(60, Math.min(refreshedSession.expires_in ?? 3600, 3600)),
    });
    cookieStore.set(REFRESH_COOKIE, refreshedSession.refresh_token, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: COOKIE_PATH,
      maxAge: REFRESH_MAX_AGE,
    });
    return {
      ...identity,
      accessToken: refreshedSession.access_token,
      refreshedSession,
    };
  } catch {
    clearCookieStore(cookieStore);
    return null;
  }
}

export async function revokeStaffSession() {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value ?? "";
  if (!accessToken) return;
  try {
    await authRequest<unknown>("/auth/v1/logout", {}, accessToken);
  } catch {
    // Cookies are still cleared even if the remote session has expired.
  }
}
