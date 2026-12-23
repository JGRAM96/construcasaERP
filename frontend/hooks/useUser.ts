"use client";

import { useEffect, useState } from "react";
import type { AccessStatus } from "@/lib/accessMessages";
import { getSessionUser, SessionError, type SessionUser } from "@/lib/session";

export function useUser() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessStatus, setAccessStatus] = useState<AccessStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSessionUser()
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setUser(null);
        setAccessStatus(err instanceof SessionError ? err.accessStatus : "unavailable");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { user, loading, accessStatus };
}
