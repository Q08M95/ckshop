import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Product, ProductRow, SettingsRow, ShopSettings } from "./types";
import { DEFAULT_PRIORITY, isNewFrom } from "./products";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const BUCKET = "product-images";

export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let browserClient: SupabaseClient | null = null;

/** Client dùng trên trình duyệt (giữ phiên đăng nhập admin) */
export function getBrowserClient(): SupabaseClient {
  if (!browserClient) {
    browserClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return browserClient;
}

/** Client dùng phía server, không lưu phiên */
export function getServerClient(accessToken?: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
  });
}

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
}

/** Danh sách đường dẫn ảnh của một sản phẩm (ảnh bìa trước) */
export function rowImagePaths(r: Pick<ProductRow, "image_path" | "image_paths">): string[] {
  const paths = (r.image_paths ?? []).filter(Boolean);
  if (paths.length) return paths;
  return r.image_path ? [r.image_path] : [];
}

export function rowToProduct(r: ProductRow, now = Date.now()): Product {
  const images = rowImagePaths(r).map((p) => imageUrl(p)!).filter(Boolean);
  return {
    id: r.id,
    artist: r.artist,
    albumName: r.album_name,
    version: r.version ?? "",
    category: r.category,
    price: r.price ?? null,
    available: r.available,
    isNew: isNewFrom(r.imported_at, now),
    image: images[0] ?? null,
    images,
    priority: r.priority ?? DEFAULT_PRIORITY,
    importedAt: r.imported_at ?? null,
    sortOrder: r.sort_order,
  };
}

export function rowToSettings(r: SettingsRow): ShopSettings {
  return {
    shopName: r.shop_name,
    tagline: r.tagline,
    messengerUrl: r.messenger_url,
    announcement: r.announcement,
    address: r.address ?? "",
    mapUrl: r.map_url ?? "",
    phone: r.phone ?? "",
    facebookUrl: r.facebook_url ?? "",
    tiktokUrl: r.tiktok_url ?? "",
    instagramUrl: r.instagram_url ?? "",
    shopeeUrl: r.shopee_url ?? "",
  };
}
