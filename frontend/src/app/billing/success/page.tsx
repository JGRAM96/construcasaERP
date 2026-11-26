import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { BillingSuccessFlow } from "@/components/billing/BillingSuccessFlow";

export default async function BillingSuccessPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    redirect("/login?next=/billing/success");
  }

  return (
    <div className="min-h-screen bg-tuvia-light flex items-center justify-center p-4">
      <Suspense
        fallback={
          <div className="text-center text-sm text-tuvia-dark/60">Cargando…</div>
        }
      >
        <BillingSuccessFlow />
      </Suspense>
    </div>
  );
}
