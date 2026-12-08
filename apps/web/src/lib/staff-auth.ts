"use client";

const COOKIE_SESSION = "cookie-session";

// Clear the previous browser-stored Supabase staff tokens after this migration.
if (typeof window !== "undefined") {
  try { window.localStorage.removeItem("bbm-v2-staff-auth"); } catch { /* storage may be unavailable */ }
}

type AuthPayload = {
  error?: string;
  user?: { id: string; email?: string };
  role?: "owner" | "manager" | "staff";
};

async function readPayload(response: Response): Promise<AuthPayload> {
  return response.json().catch(() => ({} as AuthPayload));
}

export async function staffSignIn(email: string, password: string): Promise<string> {
  const response = await fetch("/api/staff/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password }),
    cache: "no-store",
  });
  const payload = await readPayload(response);
  if (!response.ok) {
    if (payload.error === "STAFF_ACCESS_REQUIRED") {
      throw new Error("This account is not an active appointment staff member.");
    }
    throw new Error(payload.error || "Sign-in failed.");
  }
  return COOKIE_SESSION;
}

export async function getStaffAccessToken(): Promise<string | null> {
  const response = await fetch("/api/staff/auth/session", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) return null;
  return COOKIE_SESSION;
}

export async function staffSignOut() {
  await fetch("/api/staff/auth/logout", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
  });
}
