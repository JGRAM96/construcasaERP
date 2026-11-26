import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const API_URL =
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

/**
 * Proxy autenticado hacia el backend GET /organizations/me (polling post-Stripe).
 */
export async function GET() {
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

  const res = await fetch(`${API_URL}/organizations/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  const text = await res.text();
  const ct = res.headers.get("Content-Type") || "application/json";
  return new NextResponse(text, {
    status: res.status,
    headers: { "Content-Type": ct },
  });
}
