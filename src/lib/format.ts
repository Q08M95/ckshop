const vnd = new Intl.NumberFormat("vi-VN");

export function formatPrice(n: number | null | undefined): string {
  return n == null ? "Liên hệ" : `${vnd.format(n)}đ`;
}

/** Bỏ dấu tiếng Việt + chữ thường, dùng cho tìm kiếm */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export const CATEGORY_LABEL: Record<string, string> = {
  ALBUM: "Album",
  MERCHANDISE: "Merch",
  LIGHTSTICK: "Lightstick",
  DVD: "DVD",
  "PACK CARD": "Pack card",
};

export function categoryLabel(c: string): string {
  return CATEGORY_LABEL[c] ?? c.charAt(0) + c.slice(1).toLowerCase();
}
