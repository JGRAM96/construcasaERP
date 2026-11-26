"use client";

import { useRouter, usePathname } from "next/navigation";
import {
  buildDemoRegisterHrefWithLead,
  getDemoFloatingSubtitle,
} from "@/lib/demoRegisterUrl";

/**
 * CTA flotante solo dentro del layout `/demo/*`.
 */
export function DemoFloatingCTA() {
  const router = useRouter();
  const pathname = usePathname();
  const subtitle = getDemoFloatingSubtitle(pathname);

  function goRegister() {
    const href = buildDemoRegisterHrefWithLead("floating", pathname);
    router.push(href);
  }

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex justify-stretch px-4 pt-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:left-auto sm:justify-end sm:p-0"
      style={{
        paddingBottom: "max(1rem, env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div className="pointer-events-auto flex w-full flex-col items-stretch gap-1.5 sm:w-auto sm:items-end">
        {subtitle ? (
          <p className="mx-auto max-w-md text-center text-[11px] leading-snug text-tuvia-dark/65 sm:mx-0 sm:max-w-[16rem] sm:text-right sm:text-xs">
            {subtitle}
          </p>
        ) : null}
        <button
          type="button"
          onClick={goRegister}
          aria-label="Crear cuenta gratis"
          className="motion-safe:animate-fade-up motion-reduce:opacity-100 w-full rounded-xl bg-tuvia-primary px-5 py-3.5 text-center text-sm font-semibold text-white shadow-lg shadow-tuvia-primary/20 ring-1 ring-white/10 transition-transform duration-200 ease-out hover:scale-[1.03] hover:shadow-xl hover:shadow-tuvia-primary/25 active:scale-[0.98] sm:w-auto sm:min-w-[14rem] sm:rounded-full sm:px-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
        >
          Crear mi cuenta gratis
        </button>
      </div>
    </div>
  );
}
