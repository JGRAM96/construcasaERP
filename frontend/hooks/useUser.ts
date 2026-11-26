"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabaseClient";

export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();

    async function fetchUser() {
      try {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();
        setUser(currentUser);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    fetchUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;
      setUser((prev) => {
        // TOKEN_REFRESHED al volver a la pestaña: mismo usuario, nueva referencia.
        // Sin esto, useUserRole vuelve a fetch /organizations/me y el layout muestra "Cargando aplicación…".
        if (event === "TOKEN_REFRESHED" && prev?.id === nextUser?.id) {
          return prev;
        }
        return nextUser;
      });
    });

    return () => subscription.unsubscribe();
  }, []);

  return { user, loading };
}
