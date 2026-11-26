import { cn } from "@/lib/utils";

/** Enlaces principales del sidebar (app + demo). */
export function sidebarNavItemClass(active: boolean): string {
  return cn(
    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
    active
      ? "bg-tuvia-primary/10 text-tuvia-primary"
      : "text-tuvia-dark/70 hover:bg-tuvia-light hover:text-tuvia-dark"
  );
}

/** Sub-enlace indentado (p. ej. historial de nómina). */
export function sidebarNavSubItemClass(active: boolean): string {
  return cn(
    "flex items-center gap-3 px-3 py-2.5 pl-10 rounded-lg text-sm font-medium transition-colors",
    active
      ? "bg-tuvia-primary/10 text-tuvia-primary"
      : "text-tuvia-dark/70 hover:bg-tuvia-light hover:text-tuvia-dark"
  );
}
