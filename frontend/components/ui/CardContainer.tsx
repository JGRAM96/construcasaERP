"use client";

import { cn } from "@/lib/utils";

interface CardContainerProps {
  children: React.ReactNode;
  className?: string;
}

export function CardContainer({ children, className }: CardContainerProps) {
  return (
    <div
      className={cn(
        "rounded-lg bg-white p-3 shadow-sm",
        className
      )}
    >
      {children}
    </div>
  );
}
