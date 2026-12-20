import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// The stored method value "Flexiq Verve" drives backend processing, so it stays
// as is. Users should only ever see it as a normal bank payment.
export function displayMethod(method?: string | null): string {
  if (method === "Flexiq Verve") return "Bank payment";
  return method || "—";
}
