import { NextResponse } from "next/server";
import {
  applyCustomerSessionCookies,
  getCustomerSession,
} from "@/lib/customer-session";
import { supabaseRestAsUser } from "@/lib/supabase-rest";
import { isSavedNailDesignCollection, type SavedNailDesign } from "@/features/catalogue/nail-customization";

type CollectionRow = { designs: unknown };

function withRefreshedCookies(
  response: NextResponse,
  session: Awaited<ReturnType<typeof getCustomerSession>>
) {
  if (session?.refreshedSession) applyCustomerSessionCookies(response, session.refreshedSession);
  return response;
}

export async function GET() {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ error: "CUSTOMER_AUTH_REQUIRED" }, { status: 401 });

  try {
    const rows = await supabaseRestAsUser<CollectionRow[]>(
      "/rest/v1/customer_nail_design_collections?select=designs&user_id=eq." +
        encodeURIComponent(session.user.id) + "&limit=1",
      session.accessToken
    );
    const designs = Array.isArray(rows) && isSavedNailDesignCollection(rows[0]?.designs)
      ? rows[0].designs
      : [];
    return withRefreshedCookies(
      NextResponse.json({ designs }, { headers: { "Cache-Control": "no-store" } }),
      session
    );
  } catch {
    return NextResponse.json({ error: "CUSTOMER_DESIGN_READ_FAILED" }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ error: "CUSTOMER_AUTH_REQUIRED" }, { status: 401 });

  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 131072) {
    return NextResponse.json({ error: "REQUEST_TOO_LARGE" }, { status: 413 });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  if (!payload || typeof payload !== "object" ||
      !isSavedNailDesignCollection((payload as { designs?: unknown }).designs)) {
    return NextResponse.json({ error: "INVALID_DESIGN_COLLECTION" }, { status: 400 });
  }

  const designs = (payload as { designs: SavedNailDesign[] }).designs.map((design) => ({
    id: design.id,
    name: design.name.trim(),
    productId: design.productId,
    customization: design.customization,
    createdAt: design.createdAt,
  }));

  try {
    await supabaseRestAsUser<unknown>(
      "/rest/v1/customer_nail_design_collections?on_conflict=user_id",
      session.accessToken,
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: session.user.id,
          designs,
          updated_at: new Date().toISOString(),
        }),
      }
    );
    return withRefreshedCookies(
      NextResponse.json({ ok: true, count: designs.length }),
      session
    );
  } catch {
    return NextResponse.json({ error: "CUSTOMER_DESIGN_WRITE_FAILED" }, { status: 503 });
  }
}


/** Deletes only the authenticated customer's cloud gallery row. */
export async function DELETE() {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ error: "CUSTOMER_AUTH_REQUIRED" }, { status: 401 });

  try {
    await supabaseRestAsUser<unknown>(
      "/rest/v1/customer_nail_design_collections?user_id=eq." +
        encodeURIComponent(session.user.id),
      session.accessToken,
      { method: "DELETE", headers: { Prefer: "return=minimal" } }
    );
    return withRefreshedCookies(
      NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }),
      session
    );
  } catch {
    return NextResponse.json({ error: "CUSTOMER_DESIGN_DELETE_FAILED" }, { status: 503 });
  }
}
