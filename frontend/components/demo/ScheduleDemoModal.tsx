"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { postDemoRequest } from "@/lib/demoRequestApi";

export type ScheduleDemoModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Formulario modal para solicitar demo; POST /demo-request (público).
 */
export function ScheduleDemoModal({
  open,
  onOpenChange,
}: ScheduleDemoModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const reset = useCallback(() => {
    setName("");
    setEmail("");
    setPhone("");
    setMessage("");
    setError(null);
    setSent(false);
  }, []);

  const close = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  useEffect(() => {
    if (!open && !sending) {
      reset();
    }
  }, [open, sending, reset]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setError(null);
    setSending(true);
    try {
      await postDemoRequest({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        message: message.trim() || undefined,
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-demo-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        aria-label="Cerrar"
        onClick={close}
      />
      <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl max-h-[min(90vh,640px)] overflow-y-auto">
        <button
          type="button"
          onClick={close}
          className="absolute right-3 top-3 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Cerrar"
        >
          <X className="h-5 w-5" />
        </button>
        <h2
          id="schedule-demo-title"
          className="pr-10 text-lg font-semibold text-tuvia-dark"
        >
          Agendar demo
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Déjanos tus datos y te contactamos para coordinar una sesión en vivo.
        </p>

        {sent ? (
          <>
            <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-900">
              Te contactaremos pronto para agendar tu demo
            </p>
            <div className="mt-6 flex justify-end">
              <PrimaryButton type="button" onClick={close}>
                Cerrar
              </PrimaryButton>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="demo-name"
                className="block text-sm font-medium text-slate-700"
              >
                Nombre <span className="text-red-600">*</span>
              </label>
              <input
                id="demo-name"
                type="text"
                autoComplete="name"
                required
                maxLength={200}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-tuvia-dark focus:border-tuvia-primary focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
              />
            </div>
            <div>
              <label
                htmlFor="demo-email"
                className="block text-sm font-medium text-slate-700"
              >
                Correo electrónico <span className="text-red-600">*</span>
              </label>
              <input
                id="demo-email"
                type="email"
                autoComplete="email"
                required
                maxLength={320}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-tuvia-dark focus:border-tuvia-primary focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
              />
            </div>
            <div>
              <label
                htmlFor="demo-phone"
                className="block text-sm font-medium text-slate-700"
              >
                Teléfono <span className="text-slate-400 font-normal">(opcional)</span>
              </label>
              <input
                id="demo-phone"
                type="tel"
                autoComplete="tel"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-tuvia-dark focus:border-tuvia-primary focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
              />
            </div>
            <div>
              <label
                htmlFor="demo-message"
                className="block text-sm font-medium text-slate-700"
              >
                Mensaje <span className="text-slate-400 font-normal">(opcional)</span>
              </label>
              <textarea
                id="demo-message"
                rows={4}
                maxLength={4000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Cuéntanos el tamaño de tu equipo o qué te gustaría ver…"
                className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-tuvia-dark placeholder:text-slate-400 focus:border-tuvia-primary focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
              />
            </div>
            {error && (
              <p className="text-sm text-red-600" role="alert">
                {error}
              </p>
            )}
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={close}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <PrimaryButton type="submit" disabled={sending}>
                {sending ? "Enviando…" : "Enviar solicitud"}
              </PrimaryButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export type ScheduleDemoButtonProps = {
  /** Texto del botón que abre el modal */
  label?: string;
  className?: string;
};

/**
 * Botón que abre el modal de agendar demo.
 */
export function ScheduleDemoButton({
  label = "Agendar demo",
  className,
}: ScheduleDemoButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className}
      >
        {label}
      </button>
      <ScheduleDemoModal open={open} onOpenChange={setOpen} />
    </>
  );
}
