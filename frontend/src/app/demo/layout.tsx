import type { Metadata } from "next";
import { AppShellProviders } from "@/components/layout/AppShell";
import { DemoFloatingCTA } from "@/src/components/demo/DemoFloatingCTA";
import DemoGuard from "./DemoGuard";

export const metadata: Metadata = {
  title: "Demo",
  description:
    "Explora Tuvia con datos locales de muestra. Sin backend ni inicio de sesión.",
  robots: { index: true, follow: true },
};

export default function DemoRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <AppShellProviders>
        <DemoGuard>{children}</DemoGuard>
      </AppShellProviders>
      <DemoFloatingCTA />
    </>
  );
}
