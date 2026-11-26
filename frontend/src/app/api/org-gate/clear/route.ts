import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ORG_GATE_COOKIE_NAME } from "@/lib/orgGate";

/**
 * Invalida la cookie de cache del middleware (p. ej. tras Stripe checkout).
 */
export async function POST() {
  const jar = await cookies();
  jar.delete(ORG_GATE_COOKIE_NAME);
  return NextResponse.json({ ok: true });
}
