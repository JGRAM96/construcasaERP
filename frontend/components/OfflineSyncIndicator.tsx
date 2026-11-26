"use client";

import { useOfflineSync } from "@/hooks/useOfflineSync";

export function OfflineSyncIndicator() {
  const { isOnline, pendingCount, syncing } = useOfflineSync();

  if (isOnline && pendingCount === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg px-4 py-2 shadow-lg text-sm font-medium"
      style={{
        backgroundColor: isOnline
          ? syncing
            ? "#0f766e"
            : "#1E3A8A"
          : "#B91C1C",
        color: "white",
      }}
    >
      {!isOnline ? (
        <>Sin conexión · {pendingCount} pendientes</>
      ) : syncing ? (
        <>Sincronizando…</>
      ) : (
        <>{pendingCount} pendientes de enviar</>
      )}
    </div>
  );
}
