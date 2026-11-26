"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type RevealVariant = "fade-up" | "slide-left" | "slide-right" | "scale-in";

const variantClasses: Record<RevealVariant, { hidden: string; visible: string }> = {
  "fade-up": {
    hidden: "translate-y-8 opacity-0",
    visible: "translate-y-0 opacity-100",
  },
  "slide-left": {
    hidden: "translate-x-8 opacity-0",
    visible: "translate-x-0 opacity-100",
  },
  "slide-right": {
    hidden: "-translate-x-8 opacity-0",
    visible: "translate-x-0 opacity-100",
  },
  "scale-in": {
    hidden: "scale-95 opacity-0",
    visible: "scale-100 opacity-100",
  },
};

type RevealOnScrollProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  once?: boolean;
  variant?: RevealVariant;
};

export function RevealOnScroll({
  children,
  className,
  delay = 0,
  once = true,
  variant = "fade-up",
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;

    if (!element) {
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);

          if (once) {
            observer.unobserve(entry.target);
          }
        } else if (!once) {
          setIsVisible(false);
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.15 }
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, [once]);

  const classes = variantClasses[variant];

  return (
    <div
      ref={ref}
      className={cn(
        "transform-gpu transition duration-700 ease-out motion-reduce:transform-none motion-reduce:opacity-100 motion-reduce:transition-none",
        isVisible ? classes.visible : classes.hidden,
        className
      )}
      style={{ transitionDelay: `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}
