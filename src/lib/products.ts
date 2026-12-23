import type { Product } from "./types";

/** Sản phẩm được gắn nhãn "Mới về" trong bao nhiêu ngày kể từ Ngày nhập */
export const NEW_DAYS = 14;

export const PRIORITY_LABELS = ["Ghim đầu", "Cao", "Bình thường", "Thấp"] as const;
export const DEFAULT_PRIORITY = 2;

/** "Ghim đầu" → 0 … "Thấp" → 3; giá trị lạ hoặc trống → Bình thường */
export function priorityFromLabel(label: unknown): number {
  const i = PRIORITY_LABELS.findIndex((l) => l.toLowerCase() === String(label ?? "").trim().toLowerCase());
  return i < 0 ? DEFAULT_PRIORITY : i;
}

/** Ngày yyyy-mm-dd theo giờ Việt Nam */
export function todayVN(now = Date.now()): string {
  return new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
}

export function isNewFrom(importedAt: string | null | undefined, now = Date.now()): boolean {
  if (!importedAt) return false;
  const t = Date.parse(`${importedAt}T00:00:00+07:00`);
  if (Number.isNaN(t)) return false;
  const age = now - t;
  return age >= -86_400_000 && age < NEW_DAYS * 86_400_000;
}

/** Thứ tự mặc định: còn hàng → ưu tiên → ngày nhập mới hơn → thứ tự dòng trong Sheet */
export function compareDefault(a: Product, b: Product): number {
  return (
    Number(b.available) - Number(a.available) ||
    a.priority - b.priority ||
    (b.importedAt ?? "").localeCompare(a.importedAt ?? "") ||
    a.sortOrder - b.sortOrder
  );
}
