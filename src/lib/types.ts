export type Product = {
  id: string;
  artist: string;
  albumName: string;
  version: string;
  category: string;
  price: number;
  available: boolean;
  isNew: boolean;
  image: string | null;
  sortOrder: number;
};

export type ShopSettings = {
  shopName: string;
  tagline: string;
  messengerUrl: string;
  announcement: string;
};

/** Dòng dữ liệu trong bảng public.products của Supabase */
export type ProductRow = {
  id: string;
  artist: string;
  album_name: string;
  version: string;
  category: string;
  price: number;
  available: boolean;
  is_new: boolean;
  image_path: string | null;
  drive_id: string | null;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
};

export type SettingsRow = {
  id: number;
  shop_name: string;
  tagline: string;
  messenger_url: string;
  announcement: string;
};
