import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const API_URL =
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

const VALID_TIERS = ["basic", "pro", "enterprise"] as const;

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return NextResponse.json(
      { error: "Unauthorized", message: "No hay sesión" },
      { status: 401 }
    );
  }

  let body: { tier?: string; organizationId?: string; trialDays?: number; billingInterval?: string };
  try {
    body = (await req.json()) as {
      tier?: string;
      organizationId?: string;
      trialDays?: number;
      billingInterval?: string;
    };
  } catch {
    return NextResponse.json(
      { error: "Validation error", message: "Body JSON inválido" },
      { status: 400 }
    );
  }

  const tier = typeof body.tier === "string" ? body.tier.trim() : "";
  const organizationId =
    typeof body.organizationId === "string" ? body.organizationId.trim() : "";

  if (
    !tier ||
    !organizationId ||
    !VALID_TIERS.includes(tier as (typeof VALID_TIERS)[number])
  ) {
    return NextResponse.json(
      {
        error: "Validation error",
        message: "tier (basic, pro, enterprise) y organizationId son requeridos",
      },
      { status: 400 }
    );
  }

  const backendPayload: {
    tier: (typeof VALID_TIERS)[number];
    trialDays?: number;
    billingInterval?: "month" | "year";
  } = { tier: tier as (typeof VALID_TIERS)[number] };
  if (
    typeof body.trialDays === "number" &&
    Number.isInteger(body.trialDays) &&
    body.trialDays >= 1
  ) {
    backendPayload.trialDays = body.trialDays;
  }
  const bi = typeof body.billingInterval === "string" ? body.billingInterval.trim().toLowerCase() : "";
  if (bi === "year" || bi === "annual" || bi === "yearly") {
    backendPayload.billingInterval = "year";
  }

  const res = await fetch(`${API_URL}/billing/create-checkout-session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${session.access_token}`,
      "X-Organization-Id": organizationId,
    },
    body: JSON.stringify(backendPayload),
    cache: "no-store",
  });

  const text = await res.text();
  const ct = res.headers.get("Content-Type") || "application/json";
  return new NextResponse(text, {
    status: res.status,
    headers: { "Content-Type": ct },
  });
}
