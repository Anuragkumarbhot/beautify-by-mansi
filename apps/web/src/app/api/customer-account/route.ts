import { NextResponse } from "next/server";
import { z } from "zod";
import {
  applyCustomerSessionCookies,
  clearCustomerSessionCookies,
  customerAuthRequest,
  customerAuthUpdateUser,
  getCustomerSession,
  type CustomerAuthSession,
} from "@/lib/customer-session";
import { supabaseAuthUser } from "@/lib/supabase-rest";
import { cookies } from "next/headers";

const actionSchema = z.object({
  action: z.enum(["sign_in", "sign_up", "sign_out", "request_recovery", "update_password", "update_profile"]),
  email: z.string().trim().email().max(254).optional(),
  password: z.string().min(6).max(72).optional(),
  displayName: z.string().trim().min(1).max(80).optional(),
}).strict();

export async function GET() {
  try {
    const session = await getCustomerSession();
    const fullName = session?.user.user_metadata &&
      typeof session.user.user_metadata.full_name === "string"
      ? session.user.user_metadata.full_name
      : "";
    const response = NextResponse.json({
      user: session ? { id: session.user.id, email: session.user.email, fullName } : null,
    }, { headers: { "Cache-Control": "no-store" } });
    if (session?.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
    return response;
  } catch {
    return NextResponse.json({ error: "SUPABASE_NOT_CONFIGURED" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 8192) {
    return NextResponse.json({ error: "REQUEST_TOO_LARGE" }, { status: 413 });
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_ACCOUNT_REQUEST" }, { status: 400 });
  }

  if (parsed.data.action === "request_recovery") {
    if (!parsed.data.email) {
      return NextResponse.json({ error: "EMAIL_REQUIRED" }, { status: 400 });
    }
    try {
      await customerAuthRequest<unknown>("/auth/v1/recover", { email: parsed.data.email });
      return NextResponse.json({
        recoveryEmailSent: true,
        message: "If an account exists for that email, a recovery link will be sent.",
      }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return NextResponse.json({ error: "RECOVERY_REQUEST_FAILED" }, { status: 400 });
    }
  }

  if (parsed.data.action === "update_profile") {
    if (!parsed.data.displayName) {
      return NextResponse.json({ error: "DISPLAY_NAME_REQUIRED" }, { status: 400 });
    }
    const session = await getCustomerSession();
    if (!session) {
      return NextResponse.json({ error: "CUSTOMER_AUTH_REQUIRED" }, { status: 401 });
    }
    try {
      const updated = await customerAuthUpdateUser<{
        email?: string;
        user_metadata?: Record<string, unknown>;
      }>(session.accessToken, { data: { full_name: parsed.data.displayName } });
      const response = NextResponse.json({
        ok: true,
        user: {
          id: session.user.id,
          email: updated.email ?? session.user.email,
          fullName: typeof updated.user_metadata?.full_name === "string"
            ? updated.user_metadata.full_name
            : parsed.data.displayName,
        },
      }, { headers: { "Cache-Control": "no-store" } });
      if (session.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
      return response;
    } catch {
      return NextResponse.json({ error: "PROFILE_UPDATE_FAILED" }, { status: 400 });
    }
  }

  if (parsed.data.action === "update_password") {
    if (!parsed.data.password) {
      return NextResponse.json({ error: "PASSWORD_REQUIRED" }, { status: 400 });
    }
    const session = await getCustomerSession();
    if (!session) {
      return NextResponse.json({ error: "RECOVERY_SESSION_INVALID" }, { status: 401 });
    }
    try {
      await customerAuthUpdateUser<unknown>(session.accessToken, { password: parsed.data.password });
      const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
      if (session.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
      return response;
    } catch {
      return NextResponse.json({ error: "PASSWORD_UPDATE_FAILED" }, { status: 400 });
    }
  }

  if (parsed.data.action === "sign_out") {
    const cookieStore = await cookies();
    const accessToken = cookieStore.get("bbm_customer_access")?.value;
    if (accessToken) {
      try { await customerAuthRequest<unknown>("/auth/v1/logout", undefined, accessToken); } catch {
        // Local cookies must still be cleared if the remote session has expired.
      }
    }
    const response = NextResponse.json({ ok: true });
    clearCustomerSessionCookies(response);
    return response;
  }

  if (!parsed.data.email || !parsed.data.password) {
    return NextResponse.json({ error: "EMAIL_AND_PASSWORD_REQUIRED" }, { status: 400 });
  }

  try {
    const auth = parsed.data.action === "sign_in"
      ? await customerAuthRequest<CustomerAuthSession>(
          "/auth/v1/token?grant_type=password",
          { email: parsed.data.email, password: parsed.data.password }
        )
      : await customerAuthRequest<CustomerAuthSession>(
          "/auth/v1/signup",
          { email: parsed.data.email, password: parsed.data.password }
        );

    if (!auth.access_token || !auth.refresh_token) {
      return NextResponse.json({
        confirmationRequired: true,
        message: "Confirm the email address, then sign in.",
      }, { status: 200 });
    }

    const user = await supabaseAuthUser(auth.access_token);
    const response = NextResponse.json({
      user: { id: user.id, email: user.email },
    }, { headers: { "Cache-Control": "no-store" } });
    applyCustomerSessionCookies(response, auth);
    return response;
  } catch (error) {
    if (error instanceof Error && error.message === "SUPABASE_NOT_CONFIGURED") {
      return NextResponse.json({ error: "SUPABASE_NOT_CONFIGURED" }, { status: 503 });
    }
    return NextResponse.json({
      error: parsed.data.action === "sign_in" ? "INVALID_EMAIL_OR_PASSWORD" : "ACCOUNT_CREATION_FAILED",
    }, { status: parsed.data.action === "sign_in" ? 401 : 400 });
  }
}
