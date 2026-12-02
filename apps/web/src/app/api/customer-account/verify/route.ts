import { NextResponse } from "next/server";
import { z } from "zod";
import {
  applyCustomerSessionCookies,
  customerAuthRequest,
  type CustomerAuthSession,
} from "@/lib/customer-session";
import { supabaseAuthUser } from "@/lib/supabase-rest";

const verificationTypes = ["email", "signup", "recovery"] as const;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = z.object({
    token_hash: z.string().regex(/^[A-Za-z0-9_-]{16,512}$/),
    type: z.enum(verificationTypes),
  }).safeParse({
    token_hash: url.searchParams.get("token_hash"),
    type: url.searchParams.get("type"),
  });

  if (!parsed.success) {
    return NextResponse.redirect(new URL("/virtual-store?account=verification_failed", url));
  }

  try {
    const session = await customerAuthRequest<CustomerAuthSession>("/auth/v1/verify", {
      token_hash: parsed.data.token_hash,
      type: parsed.data.type,
    });
    if (!session.access_token || !session.refresh_token) {
      throw new Error("VERIFICATION_SESSION_MISSING");
    }
    await supabaseAuthUser(session.access_token);

    const destination = parsed.data.type === "recovery"
      ? "/account/recovery"
      : "/virtual-store?account=confirmed";
    const response = NextResponse.redirect(new URL(destination, url), { status: 303 });
    applyCustomerSessionCookies(response, session);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    const destination = parsed.data.type === "recovery"
      ? "/account/recovery?status=invalid"
      : "/virtual-store?account=verification_failed";
    return NextResponse.redirect(new URL(destination, url), { status: 303 });
  }
}
