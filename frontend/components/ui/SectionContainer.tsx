"use client";

import { cn } from "@/lib/utils";

interface SectionContainerProps {
  children: React.ReactNode;
  className?: string;
  background?: "white" | "light";
}

export function SectionContainer({
  children,
  className,
  background = "white",
}: SectionContainerProps) {
  return (
    <section
      className={cn(
        "py-16 sm:py-20",
        background === "light" && "bg-tuvia-light/50",
        className
      )}
    >
      {children}
    </section>
  );
}
