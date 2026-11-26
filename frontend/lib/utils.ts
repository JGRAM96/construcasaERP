import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Returns YYYY-MM-DD for API params. Handles ISO datetime strings. */
export function toWeekStartParam(value: string): string {
  return value.slice(0, 10);
}

/** Clave de fecha local (AAAA-MM-DD) en zona horaria de México. Usar getFullYear/getDate, no UTC. */
export function toDateKeyLocal(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
