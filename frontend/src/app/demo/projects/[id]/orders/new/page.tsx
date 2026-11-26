import { redirect } from "next/navigation";

/** Misma redirección que en `(app)` pero con prefijo `/demo`. */
export default async function DemoLegacyNewOrderRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/demo/orders/new?projectId=${encodeURIComponent(id)}`);
}
