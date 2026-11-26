"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { buildWhatsAppUrl } from "./landingConstants";

export function LandingNav() {
  return (
    <header className="landing-nav sticky top-0 z-50 border-b border-slate-200/60 bg-white/80 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:h-[4.25rem] sm:px-6">
        <Logo variant="navbar" href="/" className="h-8 w-[120px]" />
        <nav className="flex items-center gap-1.5 sm:gap-2">
          <Link
            href="#producto"
            className="hidden rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:inline-block"
          >
            Producto
          </Link>
          <Link
            href="#como-funciona"
            className="hidden rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:inline-block"
          >
            Cómo funciona
          </Link>
          <Link
            href="#precios"
            className="hidden rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:inline-block"
          >
            Precios
          </Link>
          <Link
            href="#demo"
            className="hidden rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:inline-block"
          >
            Demo
          </Link>
          <Link
            href="/demo-access"
            className="rounded-full bg-tuvia-primary px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-tuvia-primary/90 sm:px-4 sm:text-sm"
          >
            Ver demo
          </Link>
          <Link
            href="/login"
            className="rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            Iniciar sesión
          </Link>
          <a
            href={buildWhatsAppUrl("quickQuestion")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 sm:gap-1.5 sm:px-3 sm:text-sm"
          >
            <MessageCircle className="h-3.5 w-3.5 text-[#25D366] sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">WhatsApp</span>
          </a>
        </nav>
      </div>
    </header>
  );
}
