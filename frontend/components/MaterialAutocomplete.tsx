"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { apiClient } from "@/lib/apiClient";

type CatalogItem = { name: string; unit: string };

type Props = {
  value: string;
  unitValue: string;
  onChange: (material: string, unit: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
  /** Primer campo del formulario (p. ej. móvil). */
  autoFocus?: boolean;
  /**
   * Dropdown casi a ancho de pantalla con márgenes mínimos (evita recortes en modales / móvil).
   */
  dropdownFullWidth?: boolean;
  /**
   * Lista bajo el input con position absolute (modal / sin portal; evita problemas RSC).
   */
  dropdownInline?: boolean;
  onInputFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
};

const DROPDOWN_Z_PORTAL = "z-[10050]";

export function MaterialAutocomplete({
  value,
  unitValue,
  onChange,
  placeholder = "Buscar material…",
  className = "",
  inputClassName = "",
  disabled = false,
  autoFocus = false,
  dropdownFullWidth = false,
  dropdownInline = false,
  onInputFocus,
}: Props) {
  const [query, setQuery] = useState(value);
  useEffect(() => {
    setQuery(value);
  }, [value]);
  const [suggestions, setSuggestions] = useState<CatalogItem[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dropdownRect, setDropdownRect] = useState<{ top: number; left: number; width: number } | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLUListElement | null>(null);

  const searchMaterials = useCallback(async (q: string) => {
    if (!q.trim()) {
      setSuggestions([]);
      return;
    }
    setLoading(true);
    try {
      const data = await apiClient.get<CatalogItem[]>(
        `/materials/search?q=${encodeURIComponent(q.trim())}&limit=10`
      );
      setSuggestions(Array.isArray(data) ? data : []);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => searchMaterials(query), 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, searchMaterials]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      const inContainer = containerRef.current?.contains(target);
      const inDropdown = dropdownRef.current?.contains(target);
      if (!inContainer && !inDropdown) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const updateDropdownRect = useCallback(() => {
    if (dropdownInline) {
      setDropdownRect(null);
      return;
    }
    if (showDropdown && inputRef.current && typeof document !== "undefined") {
      const rect = inputRef.current.getBoundingClientRect();
      if (dropdownFullWidth) {
        const gutter = 12;
        const w = Math.max(0, window.innerWidth - gutter * 2);
        setDropdownRect({
          top: rect.bottom + 4,
          left: gutter,
          width: w,
        });
      } else {
        setDropdownRect({
          top: rect.bottom + 4,
          left: rect.left,
          width: rect.width,
        });
      }
    } else {
      setDropdownRect(null);
    }
  }, [showDropdown, dropdownFullWidth, dropdownInline]);

  useEffect(() => {
    updateDropdownRect();
  }, [showDropdown, query, suggestions, updateDropdownRect]);

  useEffect(() => {
    if (!showDropdown || dropdownInline) return;
    const onScrollOrResize = () => updateDropdownRect();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [showDropdown, updateDropdownRect, dropdownInline]);

  const handleSelect = (item: CatalogItem) => {
    setQuery(item.name);
    onChange(item.name, item.unit);
    setShowDropdown(false);
    setSuggestions([]);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setQuery(v);
    setShowDropdown(true);
    if (!v) onChange("", "");
  };

  const handleBlur = () => {
    setTimeout(() => setShowDropdown(false), 150);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setShowDropdown(false);
  };

  const listShell =
    "bg-white border border-slate-200 rounded-lg shadow-xl max-h-[min(50vh,16rem)] overflow-y-auto overscroll-contain";

  const dropdownItems =
    loading ? (
      <li className="px-3 py-2 text-sm text-tuvia-dark/60">Buscando…</li>
    ) : suggestions.length > 0 ? (
      suggestions.map((item) => (
        <li
          key={item.name}
          className="cursor-pointer px-3 py-2 text-sm hover:bg-slate-100"
          onMouseDown={(e) => {
            e.preventDefault();
            handleSelect(item);
          }}
        >
          {item.name} <span className="text-tuvia-dark/60">({item.unit})</span>
        </li>
      ))
    ) : query.trim() ? (
      <li
        className="cursor-pointer px-3 py-2 text-sm hover:bg-slate-100"
        onMouseDown={(e) => {
          e.preventDefault();
          handleSelect({ name: query.trim(), unit: unitValue || "" });
        }}
      >
        Usar &quot;{query.trim()}&quot;
      </li>
    ) : null;

  return (
    <div ref={containerRef} className={`relative w-full overflow-visible ${className}`}>
      <div className="relative w-full">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={(e) => {
            setShowDropdown(true);
            onInputFocus?.(e);
          }}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          className={`w-full rounded-lg border border-slate-200 px-3 py-2 text-sm ${inputClassName}`}
          autoComplete="off"
          autoFocus={autoFocus}
        />
        {showDropdown &&
          (query || suggestions.length > 0) &&
          dropdownInline && (
            <ul
              ref={(el) => {
                dropdownRef.current = el;
              }}
              className={`absolute left-0 right-0 top-full z-[999] mt-1 w-full ${listShell}`}
            >
              {dropdownItems}
            </ul>
          )}
        {showDropdown &&
          (query || suggestions.length > 0) &&
          !dropdownInline &&
          dropdownRect &&
          typeof document !== "undefined" &&
          createPortal(
            <ul
              ref={(el) => {
                dropdownRef.current = el;
              }}
              className={`fixed ${listShell} ${DROPDOWN_Z_PORTAL}`}
              style={{
                top: dropdownRect.top,
                left: dropdownRect.left,
                width: dropdownRect.width,
              }}
            >
              {dropdownItems}
            </ul>,
            document.body
          )}
      </div>
    </div>
  );
}
