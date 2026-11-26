import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MetaPixelLoader } from "./MetaPixelLoader";

export const metadata: Metadata = {
  title: {
    absolute:
      "Plantilla de control de obra en Excel (Gratis) | Tuvia",
  },
  description:
    "Descarga gratis una plantilla de Excel para controlar materiales, nómina y utilidad en tu obra.",
  openGraph: {
    title:
      "Plantilla de control de obra en Excel (Gratis) | Tuvia",
    description:
      "Descarga gratis una plantilla de Excel para controlar materiales, nómina y utilidad en tu obra.",
  },
};

const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";

export default function PlantillaControlObraLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      {pixelId ? <MetaPixelLoader pixelId={pixelId} /> : null}
      {children}
    </>
  );
}
