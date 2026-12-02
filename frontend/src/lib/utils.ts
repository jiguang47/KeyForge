import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | undefined | null): string {
  if (amount == null || Number.isNaN(Number(amount))) return "¥0";
  const num = Number(amount);
  return Number.isInteger(num) ? `¥${num.toLocaleString("zh-CN")}` : `¥${num.toFixed(2)}`;
}

export function formatTimeShort(iso?: string | null): string {
  if (!iso) return "刚刚";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
