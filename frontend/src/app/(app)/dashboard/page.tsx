"use client";

import { useEffect } from "react";
import { useAppRouter } from "@/hooks/useAppRouter";
import { usePermissions } from "@/hooks/useUserRole";

export default function DashboardRouterPage() {
  const router = useAppRouter();
  const { permissions: p, loading, user } = usePermissions();

  useEffect(() => {
    if (loading || !user) return;

    if (p.payroll.canCreate || p.payroll.canEdit || p.payroll.canDelete) {
      router.replace("/dashboard/admin");
      return;
    }
    if (
      p.estimations.canCreate ||
      p.attendance.canCreate ||
      p.attendance.canEdit
    ) {
      router.replace("/dashboard/resident");
      return;
    }
    if (p.orders.canView) {
      router.replace("/dashboard/compras");
      return;
    }
    router.replace("/dashboard/admin");
  }, [p, loading, user, router]);

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6">
      <p className="text-tuvia-dark/60 py-12 text-center">Redirigiendo…</p>
    </div>
  );
}
