import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";
import { OnboardingLogoutButton } from "@/components/onboarding/OnboardingLogoutButton";

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-tuvia-light flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6">
          <Logo variant="navbar" href="/" />
          <span className="ml-4 text-sm text-tuvia-dark/60">Configuración inicial</span>
        </div>
      </header>
      <main className="flex-1 flex items-center justify-center p-4">{children}</main>
      <footer className="py-4 text-center text-xs text-tuvia-dark/50">
        <OnboardingLogoutButton />
      </footer>
    </div>
  );
}
