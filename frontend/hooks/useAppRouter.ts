"use client";

import { useRouter as useNextRouter } from "next/navigation";
import { useMemo } from "react";
import { usePrefixedHref } from "@/hooks/usePrefixedHref";

type NextRouter = ReturnType<typeof useNextRouter>;

/**
 * Igual que `useRouter` de Next, pero `push`/`replace` aplican el prefijo `/demo`
 * cuando la sesión de navegación está bajo `/demo`.
 */
export function useAppRouter(): NextRouter {
  const router = useNextRouter();
  const to = usePrefixedHref();
  return useMemo(
    () => ({
      ...router,
      push: ((href: Parameters<NextRouter["push"]>[0], opts?: Parameters<NextRouter["push"]>[1]) => {
        if (typeof href === "string") return router.push(to(href), opts);
        return router.push(href, opts);
      }) as NextRouter["push"],
      replace: ((
        href: Parameters<NextRouter["replace"]>[0],
        opts?: Parameters<NextRouter["replace"]>[1]
      ) => {
        if (typeof href === "string") return router.replace(to(href), opts);
        return router.replace(href, opts);
      }) as NextRouter["replace"],
    }),
    [router, to]
  );
}
