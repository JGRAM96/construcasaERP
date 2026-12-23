"use client";

import { ACCESS_MESSAGES, type AccessStatus } from "@/lib/accessMessages";
import { logout } from "@/lib/session";

export function AccessStatusScreen({ status }: { status: AccessStatus }) {
  const { title, body } = ACCESS_MESSAGES[status];
  return (
    <div className="min-h-screen flex items-center justify-center bg-tuvia-light p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-tuvia-dark">{title}</h1>
        <p className="mt-3 text-sm text-tuvia-dark/70">{body}</p>
        <button
          type="button"
          onClick={() => (status === "forbidden" ? logout() : window.location.reload())}
          className="mt-6 rounded-lg bg-tuvia-primary px-5 py-3 text-sm font-semibold text-white shadow-sm"
        >
          {status === "forbidden" ? "Salir" : "Recargar"}
        </button>
      </div>
    </div>
  );
}
