"use client";

import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  QueryClient,
  QueryClientProvider,
  IsRestoringProvider,
  defaultShouldDehydrateQuery,
} from "@tanstack/react-query";
import type { Query } from "@tanstack/react-query";
import {
  persistQueryClientRestore,
  persistQueryClientSubscribe,
} from "@tanstack/react-query-persist-client";
import {
  attachRqPersistWindowDebug,
  getOrCreateQueryPersister,
  onPersistQueryClientRestored,
  RQ_PERSIST_BUSTER,
  RQ_PERSIST_GCTIME_MS,
  RQ_PERSIST_MAX_AGE_MS,
  shouldPersistQueryToStorage,
} from "@/lib/rqPersistence";

function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        retry: 1,
        gcTime: RQ_PERSIST_GCTIME_MS,
        networkMode: "always",
      },
      // Nunca dejar escrituras en pausa para enviarlas al volver la red.
      mutations: { networkMode: "always" },
    },
  });
}

const persistDehydrateOptions = {
  shouldDehydrateMutation: () => false,
  shouldDehydrateQuery: (query: Query) =>
    defaultShouldDehydrateQuery(query) &&
    shouldPersistQueryToStorage(query),
};

/**
 * Misma semántica que `PersistQueryClientProvider`, pero sin cambiar el tipo de
 * proveedor entre renders (antes: `QueryClientProvider` → `PersistQueryClientProvider`).
 * Eso remontaba todo el árbol y podía disparar React #310 en rutas como `/demo`.
 */
function QueryPersistBridge({
  queryClient,
  children,
}: {
  queryClient: QueryClient;
  children: ReactNode;
}) {
  const [persister, setPersister] = useState<ReturnType<
    typeof getOrCreateQueryPersister
  > | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const didRestoreRef = useRef(false);

  useEffect(() => {
    setPersister(getOrCreateQueryPersister());
  }, []);

  useEffect(() => {
    if (!persister || didRestoreRef.current) return;
    didRestoreRef.current = true;
    setIsRestoring(true);
    const options = {
      queryClient,
      persister,
      buster: RQ_PERSIST_BUSTER,
      maxAge: RQ_PERSIST_MAX_AGE_MS,
      dehydrateOptions: persistDehydrateOptions,
    };
    void persistQueryClientRestore(options)
      .then(() => {
        onPersistQueryClientRestored(queryClient);
      })
      .catch(() => {})
      .finally(() => {
        setIsRestoring(false);
      });
  }, [queryClient, persister]);

  useEffect(() => {
    if (!persister || isRestoring) return undefined;
    return persistQueryClientSubscribe({
      queryClient,
      persister,
      buster: RQ_PERSIST_BUSTER,
      dehydrateOptions: persistDehydrateOptions,
    });
  }, [queryClient, persister, isRestoring]);

  return (
    <IsRestoringProvider value={isRestoring}>{children}</IsRestoringProvider>
  );
}

/**
 * React Query + persistencia local (listados filtrados).
 */
export function AppQueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createAppQueryClient);

  useEffect(() => {
    return attachRqPersistWindowDebug(queryClient);
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <QueryPersistBridge queryClient={queryClient}>{children}</QueryPersistBridge>
    </QueryClientProvider>
  );
}
