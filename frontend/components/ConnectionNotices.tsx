"use client";

/**
 * Avisos globales que no desmontan la pantalla (lo capturado en formularios se conserva):
 * sesión de Access vencida y guardado fallido por falta de conexión.
 */

import { useEffect, useState } from "react";
import {
  OFFLINE_SAVE_EVENT,
  OFFLINE_SAVE_MESSAGE,
  SESSION_EXPIRED_EVENT,
  SESSION_OK_EVENT,
} from "@/lib/accessFetch";

/** Base de la antigua cola sin conexión; se borra del navegador sin reenviar nada. */
const LEGACY_OFFLINE_DB = "tuvia-offline-queue";

const buttonClass = "rounded-md border border-current px-3 py-1.5 text-sm font-semibold";

export function ConnectionNotices() {
  const [expired, setExpired] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.indexedDB?.deleteDatabase(LEGACY_OFFLINE_DB);
    } catch {
      // IndexedDB bloqueado: no hay nada que reenviar de todos modos
    }

    const onExpired = () => setExpired(true);
    const onOk = () => {
      setExpired(false);
      setOffline(null);
    };
    const onOffline = (e: Event) =>
      setOffline((e as CustomEvent<string | undefined>).detail ?? OFFLINE_SAVE_MESSAGE);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    window.addEventListener(SESSION_OK_EVENT, onOk);
    window.addEventListener(OFFLINE_SAVE_EVENT, onOffline);
    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
      window.removeEventListener(SESSION_OK_EVENT, onOk);
      window.removeEventListener(OFFLINE_SAVE_EVENT, onOffline);
    };
  }, []);

  if (!expired && !offline) return null;

  return (
    <div className="fixed inset-x-0 top-0 z-[100] space-y-1 p-2" role="alert">
      {expired ? (
        <div className="mx-auto max-w-lg rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 shadow-lg">
          <p className="font-semibold">Tu sesión venció</p>
          <p className="mt-1 text-sm">
            Para no perder lo escrito, entra en otra pestaña, regresa aquí y vuelve a guardar. Si
            recargas, lo que no esté guardado se pierde.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <a href="/dashboard" target="_blank" rel="noopener" className={buttonClass}>
              Entrar en otra pestaña
            </a>
            <button type="button" className={buttonClass} onClick={() => window.location.reload()}>
              Recargar
            </button>
            <button type="button" className={buttonClass} onClick={() => setExpired(false)}>
              Cerrar aviso
            </button>
          </div>
        </div>
      ) : null}
      {offline ? (
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-red-800 shadow-lg">
          <p className="text-sm font-medium">{offline}</p>
          <button type="button" className={buttonClass} onClick={() => setOffline(null)}>
            Cerrar
          </button>
        </div>
      ) : null}
    </div>
  );
}
