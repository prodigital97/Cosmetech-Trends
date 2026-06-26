import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { env } from "@/lib/env";

// Sanity calls this endpoint on every publish/update (configure the
// webhook in sanity.io/manage → API → Webhooks). We verify a shared
// secret, then revalidate the feed so the new story shows up instantly.
//
// The secret can be sent either as a header (x-revalidate-secret) or as
// a ?secret= query param, whichever is easier to configure.
export async function POST(req: NextRequest) {
  if (!env.revalidateSecret) {
    return NextResponse.json(
      { ok: false, error: "Revalidation secret not configured on the server." },
      { status: 500 }
    );
  }

  const provided =
    req.headers.get("x-revalidate-secret") ||
    req.nextUrl.searchParams.get("secret") ||
    "";

  if (provided !== env.revalidateSecret) {
    return NextResponse.json(
      { ok: false, error: "Invalid secret." },
      { status: 401 }
    );
  }

  revalidatePath("/");
  return NextResponse.json({ ok: true, revalidated: "/", now: Date.now() });
}

// Allow a quick manual check in the browser (no secret leaked).
export async function GET() {
  return NextResponse.json({
    ok: true,
    message: "Revalidation endpoint is live. Sanity should POST here.",
  });
}
