import { cacheLife, cacheTag } from "next/cache";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getServerClient, hasSupabase, rowToProduct, rowToSettings } from "./supabase";
import { PUBLIC_PRODUCT_COLUMNS, type Product, type ProductRow, type SettingsRow, type ShopSettings } from "./types";

export type Catalog = { products: Product[]; settings: ShopSettings; source: "supabase" | "local" };

const DEFAULT_SETTINGS: ShopSettings = {
  shopName: "CKSHOP - ALBUM KPOP",
  tagline: "Your K-pop album store",
  messengerUrl: "https://m.me/keropi.ckshop",
  announcement: "",
  address: "",
  mapUrl: "",
  phone: "",
  facebookUrl: "",
  tiktokUrl: "",
  instagramUrl: "",
  shopeeUrl: "",
};

/** Dữ liệu dự phòng từ data/CKSHOP_products.json khi chưa cấu hình Supabase */
async function loadLocal(): Promise<Catalog> {
  type Raw = {
    settings?: Partial<ShopSettings>;
    products: {
      id: string; artist: string; albumName: string; version: string; category: string;
      price: number; available: boolean; driveId?: string; image?: string;
    }[];
  };
  const raw: Raw = JSON.parse(
    await readFile(path.join(process.cwd(), "data", "CKSHOP_products.json"), "utf8"),
  );
  return {
    source: "local",
    settings: { ...DEFAULT_SETTINGS, ...raw.settings },
    products: raw.products.map((p, i) => {
      const image = p.driveId ? `https://drive.google.com/thumbnail?id=${p.driveId}&sz=w800` : (p.image ?? null);
      return {
        id: p.id,
        artist: p.artist.trim(),
        albumName: p.albumName.trim(),
        version: (p.version ?? "").trim(),
        category: (p.category ?? "ALBUM").trim().toUpperCase(),
        price: Number(p.price) || null,
        available: Boolean(p.available),
        isNew: i < 12,
        image,
        images: image ? [image] : [],
        priority: 2,
        importedAt: null,
        sortOrder: i,
      };
    }),
  };
}

export const CATALOG_TAG = "catalog";

/** Dữ liệu được cache, tự làm mới mỗi phút; đồng bộ từ Google Sheet sẽ xoá cache ngay */
export async function getCatalog(): Promise<Catalog> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CATALOG_TAG);

  if (!hasSupabase) return loadLocal();

  const sb = getServerClient();
  const now = Date.now();
  const [productsRes, settingsRes] = await Promise.all([
    sb.from("products").select(PUBLIC_PRODUCT_COLUMNS).eq("hidden", false).order("sort_order", { ascending: true }).limit(5000),
    sb.from("settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  if (productsRes.error) throw productsRes.error;

  return {
    source: "supabase",
    products: (productsRes.data as unknown as ProductRow[]).map((r) => rowToProduct(r, now)),
    settings: settingsRes.data ? rowToSettings(settingsRes.data as SettingsRow) : DEFAULT_SETTINGS,
  };
}
