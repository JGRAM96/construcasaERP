"use client";

import { useMemo, useState } from "react";
import { Copy, Check, Search, Tag, CornerDownLeft } from "lucide-react";

export type ContractVariableItem = {
  key: string;
  label: string;
  category: string;
  example: string;
};

type Props = {
  variables: ContractVariableItem[];
  loading?: boolean;
  error?: string | null;
  /** Claves presentes en la plantilla o lista editable (resaltado verde) */
  matchedKeys?: Set<string> | string[];
  /** Editor visual: inserta {{key}} en la posición del cursor */
  onInsertKey?: (key: string) => void;
  title?: string;
  description?: string;
  className?: string;
};

export function ContractVariablesCatalogPanel({
  variables,
  loading,
  error,
  matchedKeys,
  onInsertKey,
  title = "Variables disponibles",
  description = "Formato canónico con puntos (ej. worker.name). Usa copiar o, en el editor, insertar en el cursor.",
  className = "",
}: Props) {
  const [q, setQ] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const matchSet = useMemo(() => {
    if (!matchedKeys) return null;
    return matchedKeys instanceof Set ? matchedKeys : new Set(matchedKeys);
  }, [matchedKeys]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return variables;
    return variables.filter(
      (v) =>
        v.key.toLowerCase().includes(s) ||
        v.label.toLowerCase().includes(s) ||
        v.category.toLowerCase().includes(s) ||
        v.example.toLowerCase().includes(s)
    );
  }, [variables, q]);

  const byCategory = useMemo(() => {
    const order = new Map<string, ContractVariableItem[]>();
    for (const v of filtered) {
      if (!order.has(v.category)) order.set(v.category, []);
      order.get(v.category)!.push(v);
    }
    return [...order.entries()];
  }, [filtered]);

  const copy = (key: string) => {
    void navigator.clipboard.writeText(`{{${key}}}`).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    });
  };

  return (
    <div className={className}>
      <h2 className="text-base font-semibold text-tuvia-dark mb-1 flex items-center gap-2">
        <Tag className="w-4 h-4 shrink-0" />
        {title}
      </h2>
      <p className="text-xs text-slate-500 mb-3">{description}</p>

      <div className="relative mb-3">
        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por nombre, clave o categoría…"
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-tuvia-primary focus:outline-none focus:ring-1 focus:ring-tuvia-primary/30"
          aria-label="Buscar variables"
        />
      </div>

      {loading && (
        <p className="text-sm text-slate-500">Cargando catálogo…</p>
      )}
      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && byCategory.length === 0 && (
        <p className="text-sm text-slate-500">Sin coincidencias.</p>
      )}

      {!loading && !error && byCategory.length > 0 && (
        <div className="space-y-4">
          {byCategory.map(([category, items]) => (
            <div key={category}>
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">
                {category}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {items.map((v) => {
                  const isMatched =
                    matchSet && matchSet.has(v.key);
                  return (
                    <div
                      key={v.key}
                      className={`flex items-start justify-between gap-2 rounded-lg px-3 py-2 text-sm border ${
                        isMatched
                          ? "bg-green-50 border-green-200"
                          : "bg-slate-50 border-slate-100"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <code className="text-[11px] font-mono text-slate-900 break-all">
                          {`{{${v.key}}}`}
                        </code>
                        <p className="text-xs text-slate-600 mt-0.5">{v.label}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Ej.: {v.example}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {onInsertKey && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onInsertKey(v.key)}
                            className="p-1.5 rounded hover:bg-slate-200/60 text-slate-500 hover:text-tuvia-primary transition-colors"
                            title={`Insertar {{${v.key}}} en el cursor`}
                            aria-label={`Insertar variable ${v.key}`}
                          >
                            <CornerDownLeft className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => copy(v.key)}
                          className="p-1.5 rounded hover:bg-slate-200/60 text-slate-500 hover:text-slate-700 transition-colors"
                          title={`Copiar {{${v.key}}}`}
                          aria-label={`Copiar variable ${v.key}`}
                        >
                          {copiedKey === v.key ? (
                            <Check className="w-4 h-4 text-green-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
