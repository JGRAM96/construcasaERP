import { redirect } from "next/navigation";

/** Entrada demo → mismo dashboard admin que la app (acceso validado en `DemoGuard`). */
export default function DemoIndexPage() {
  redirect("/demo/dashboard/admin");
}
