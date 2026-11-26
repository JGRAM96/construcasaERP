"use client";

import { AppLink } from "@/components/ui/AppLink";
import { cn } from "@/lib/utils";

interface LogoProps {
  variant?: "navbar" | "sidebar";
  href?: string;
  className?: string;
}

export function Logo({ variant = "navbar", href = "/", className }: LogoProps) {
  const isSidebar = variant === "sidebar";

  if (isSidebar) {
    return (
      <AppLink href={href} className={cn("flex items-center gap-2", className)}>
        <img
          src="/logo/tuvia-icon.png"
          alt="TUVIA"
          className="h-8 w-8 object-contain"
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            target.style.display = "none";
            const fallback = target.nextElementSibling;
            if (fallback) (fallback as HTMLElement).style.display = "flex";
          }}
        />
        <span
          className="hidden h-8 w-8 items-center justify-center rounded-lg bg-tuvia-primary font-semibold text-white"
          style={{ display: "none" }}
        >
          T
        </span>
        <span className="font-semibold text-tuvia-dark">TUVIA</span>
      </AppLink>
    );
  }

  return (
    <AppLink href={href} className={cn("flex items-center", className)}>
      <img
        src="/logo/tuvia-logo.png"
        alt="TUVIA"
        className="h-8 w-[120px] object-contain"
        onError={(e) => {
          const target = e.target as HTMLImageElement;
          target.style.display = "none";
          const fallback = target.nextElementSibling;
          if (fallback) (fallback as HTMLElement).style.display = "flex";
        }}
      />
      <span
        className="hidden items-center gap-2 font-semibold text-tuvia-primary"
        style={{ display: "none" }}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-tuvia-primary text-white">
          T
        </span>
        TUVIA
      </span>
    </AppLink>
  );
}
