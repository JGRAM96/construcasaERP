import { redirect } from "next/navigation";

/** Compatibilidad: rutas antiguas → formulario global (`/projects/...`, no `/demo/...`). */
export default async function LegacyNewOrderRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/orders/new?projectId=${encodeURIComponent(id)}`);
}
