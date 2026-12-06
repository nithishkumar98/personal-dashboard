import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const money = (n: number | null | undefined) => inr.format(Number(n ?? 0));
export const num = (n: number | null | undefined, d = 0) =>
  Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: d });

/** Short axis label: 1.5k, 2.2L, 1.1Cr (Indian units). */
export const compact = (v: number) => {
  const a = Math.abs(v);
  const f = (n: number) => String(Number(n.toFixed(1)));
  if (a >= 1e7) return `${f(v / 1e7)}Cr`;
  if (a >= 1e5) return `${f(v / 1e5)}L`;
  if (a >= 1e3) return `${f(v / 1e3)}k`;
  return String(v);
};
