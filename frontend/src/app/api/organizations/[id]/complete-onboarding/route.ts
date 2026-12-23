import { NextRequest, NextResponse } from "next/server";
import { resolveApiUrl } from "@/lib/internalMode";
import { identityHeaders, isSameOriginRequest } from "@/lib/serverIdentity";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json(
      { error: "Forbidden", message: "Origen no permitido" },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  if (!id || id === "me") {
    return NextResponse.json(
      { error: "Validation error", message: "ID inválido" },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Validation error", message: "Body JSON inválido" },
      { status: 400 }
    );
  }

  const headers: Record<string, string> = {
    ...identityHeaders(req),
    "Content-Type": "application/json",
    Accept: "application/json",
    "X-Organization-Id": id,
  };
  const origin = req.headers.get("origin");
  if (origin) headers.Origin = origin;
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite) headers["Sec-Fetch-Site"] = fetchSite;

  let res: Response;
  try {
    res = await fetch(
      `${resolveApiUrl()}/organizations/${encodeURIComponent(id)}/complete-onboarding`,
      { method: "PATCH", headers, body: JSON.stringify(body), cache: "no-store" }
    );
  } catch {
    return NextResponse.json(
      { error: "Unavailable", message: "Sistema no disponible. No se guardó; vuelve a intentarlo." },
      { status: 503 }
    );
  }

  const text = await res.text();
  const ct = res.headers.get("Content-Type") || "application/json";
  return new NextResponse(text, { status: res.status, headers: { "Content-Type": ct } });
}
