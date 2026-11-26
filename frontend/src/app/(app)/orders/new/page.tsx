"use client";

import { Suspense, useEffect } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { ArrowLeft } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useAppRouter } from "@/hooks/useAppRouter";
import { OrderForm } from "@/components/orders/OrderForm";
import { usePermissions } from "@/hooks/useUserRole";

function NewOrderPageContent() {
  const router = useAppRouter();
  const searchParams = useSearchParams();
  const projectId = searchParams.get("projectId");
  const { permissions: p } = usePermissions();

  useEffect(() => {
    if (!p.orders.canCreate) {
      router.replace(
        projectId ? `/projects/${projectId}/orders` : "/projects"
      );
    }
  }, [p.orders.canCreate, router, projectId]);

  if (!projectId) {
    return (
      <div className="px-3 py-8 text-center text-sm text-tuvia-dark/60">
        Indica la obra en la URL (p. ej. desde Pedidos de material).{" "}
        <AppLink href="/projects" className="font-medium text-tuvia-primary underline">
          Ir a proyectos
        </AppLink>
      </div>
    );
  }

  if (!p.orders.canCreate) {
    return (
      <div className="px-3 py-8 text-center text-sm text-tuvia-dark/60">
        Redirigiendo…
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-white">
      <header className="sticky top-0 z-30 flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 py-2">
        <AppLink
          href={`/projects/${projectId}/orders`}
          className="inline-flex items-center gap-1.5 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </AppLink>
        <h1 className="text-base font-semibold text-tuvia-dark">
          Nuevo pedido de material
        </h1>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <OrderForm
          projectId={projectId}
          variant="mobile"
          onSuccess={() => router.push(`/projects/${projectId}/orders`)}
          onCancel={() => router.back()}
        />
      </div>
    </div>
  );
}

export default function NewOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="px-3 py-8 text-center text-sm text-tuvia-dark/60">
          Cargando…
        </div>
      }
    >
      <NewOrderPageContent />
    </Suspense>
  );
}
