import { NextRequest, NextResponse } from "next/server";

const API_URL =
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

/**
 * Proxy GET → Express GET /organization/invitations/resolve-token?token=
 * (público; devuelve { id } — opcional/legacy; la aceptación es por POST /invitations/accept { token }).
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json(
      { error: "Validation error", message: "token es requerido" },
      { status: 400 }
    );
  }

  const url = new URL(`${API_URL}/organization/invitations/resolve-token`);
  url.searchParams.set("token", token);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  const text = await res.text();
  const ct = res.headers.get("Content-Type") || "application/json";
  return new NextResponse(text, {
    status: res.status,
    headers: { "Content-Type": ct },
  });
}
