"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";
import { usePrefixedHref } from "@/hooks/usePrefixedHref";

/**
 * `next/link` que antepone `/demo` a `href` string cuando corresponde.
 * Para `href` objeto (raro), no modifica.
 */
export function AppLink({ href, ...props }: ComponentProps<typeof NextLink>) {
  const to = usePrefixedHref();
  const resolved = typeof href === "string" ? to(href) : href;
  return <NextLink href={resolved} {...props} />;
}
