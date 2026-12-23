export type Product = {
  id: string;
  artist: string;
  albumName: string;
  version: string;
  category: string;
  /** null = chưa có giá, hiện "Liên hệ" */
  price: number | null;
  available: boolean;
  isNew: boolean;
  /** Ảnh bìa (= images[0]) */
  image: string | null;
  images: string[];
  /** 0 Ghim đầu · 1 Cao · 2 Bình thường · 3 Thấp */
  priority: number;
  /** Ngày nhập dạng yyyy-mm-dd */
  importedAt: string | null;
  sortOrder: number;
};

export type ShopSettings = {
  shopName: string;
  tagline: string;
  messengerUrl: string;
  announcement: string;
  address: string;
  mapUrl: string;
  phone: string;
  facebookUrl: string;
  tiktokUrl: string;
  instagramUrl: string;
  shopeeUrl: string;
};

/** Các cột khách (anon) được phép đọc */
export const PUBLIC_PRODUCT_COLUMNS =
  "id,artist,album_name,version,category,price,available,is_new,image_path,image_paths,priority,imported_at,hidden,sort_order";

/** Dòng dữ liệu trong bảng public.products của Supabase */
export type ProductRow = {
  id: string;
  artist: string;
  album_name: string;
  version: string;
  category: string;
  price: number | null;
  available: boolean;
  is_new: boolean;
  image_path: string | null;
  image_paths?: string[] | null;
  priority?: number | null;
  imported_at?: string | null;
  hidden?: boolean | null;
  sort_order: number;
  // Chỉ admin / server đọc được
  drive_id?: string | null;
  stock?: number | null;
  description?: string | null;
  image_sources?: string[] | null;
  image_synced?: string[] | null;
  image_error?: string | null;
  synced_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type SettingsRow = {
  id: number;
  shop_name: string;
  tagline: string;
  messenger_url: string;
  announcement: string;
  address?: string;
  map_url?: string;
  phone?: string;
  facebook_url?: string;
  tiktok_url?: string;
  instagram_url?: string;
  shopee_url?: string;
  sheet_url?: string;
};
