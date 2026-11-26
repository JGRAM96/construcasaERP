"use client";

import { AppShellProviders } from "@/components/layout/AppShell";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppShellProviders>{children}</AppShellProviders>;
}
