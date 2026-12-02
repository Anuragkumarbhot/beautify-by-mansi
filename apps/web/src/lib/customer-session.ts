import "server-only";

import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { supabaseAuthUser, type SupabaseAuthUser } from "@/lib/supabase-rest";

const ACCESS_COOKIE = "bbm_customer_access";
const REFRESH_COOKIE = "bbm_customer_refresh";

export type CustomerAuthSession = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: SupabaseAuthUser;
};

export type VerifiedCustomerSession = {
  user: SupabaseAuthUser;
  accessToken: string;
  refreshedSession?: CustomerAuthSession;
};

function supabaseConfig() {
  const env = getPublicEnv();
  let url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  while (url.endsWith("/")) url = url.slice(0, -1);
  if (!url || !key) throw new Error("SUPABASE_NOT_CONFIGURED");
  return { url, key };
}

export async function customerAuthRequest<T>(
  path: string,
  body?: Record<string, unknown>,
  accessToken?: string
): Promise<T> {
  const { url, key } = supabaseConfig();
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
  if (!response.ok || !payload || typeof payload !== "object") {
    throw new Error("SUPABASE_AUTH_REQUEST_FAILED");
  }
  return payload as T;
}

export async function getCustomerSession(): Promise<VerifiedCustomerSession | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
  if (!accessToken && !refreshToken) return null;

  if (accessToken) {
    try {
      const user = await supabaseAuthUser(accessToken);
      return { user, accessToken };
    } catch {
      // Attempt a refresh below when a refresh cookie is available.
    }
  }

  if (!refreshToken) return null;
  try {
    const refreshedSession = await customerAuthRequest<CustomerAuthSession>(
      "/auth/v1/token?grant_type=refresh_token",
      { refresh_token: refreshToken }
    );
    if (!refreshedSession.access_token || !refreshedSession.refresh_token) return null;
    const user = await supabaseAuthUser(refreshedSession.access_token);
    return { user, accessToken: refreshedSession.access_token, refreshedSession };
  } catch {
    return null;
  }
}

export function applyCustomerSessionCookies(
  response: NextResponse,
  session: CustomerAuthSession
) {
  if (!session.access_token || !session.refresh_token) return;
  const secure = process.env.NODE_ENV === "production";
  response.cookies.set(ACCESS_COOKIE, session.access_token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(60, Math.min(session.expires_in ?? 3600, 3600)),
  });
  response.cookies.set(REFRESH_COOKIE, session.refresh_token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function clearCustomerSessionCookies(response: NextResponse) {
  const secure = process.env.NODE_ENV === "production";
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
}


/** Updates account credentials using a verified customer access token. */
export async function customerAuthUpdateUser<T>(
  accessToken: string,
  body: Record<string, unknown>
): Promise<T> {
  const { url, key } = supabaseConfig();
  const response = await fetch(url + "/auth/v1/user", {
    method: "PUT",
    headers: {
      apikey: key,
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !payload || typeof payload !== "object") {
    throw new Error("SUPABASE_AUTH_UPDATE_FAILED");
  }
  return payload as T;
}
