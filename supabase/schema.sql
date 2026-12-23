-- =====================================================================
-- CK SHOP — Supabase schema
-- Chạy toàn bộ file này trong Supabase Dashboard → SQL Editor → New query
-- =====================================================================

-- ---------- Bảng sản phẩm ----------
create table if not exists public.products (
  id          text primary key,
  artist      text not null,
  album_name  text not null,
  version     text not null default '',
  category    text not null default 'ALBUM',
  price       integer check (price >= 0),   -- để trống = "Liên hệ"
  available   boolean not null default true,
  is_new      boolean not null default false,
  image_path  text,               -- ảnh bìa trong bucket product-images
  drive_id    text,               -- ID ảnh Google Drive gốc (tham khảo)
  sort_order  integer not null default 0,
  stock         integer check (stock is null or stock >= 0),
  description   text not null default '',
  priority      smallint not null default 2 check (priority between 0 and 3), -- 0 Ghim đầu, 1 Cao, 2 Bình thường, 3 Thấp
  imported_at   date,             -- ngày nhập: web gắn nhãn "Mới về" trong 14 ngày
  hidden        boolean not null default false,
  image_paths   text[] not null default '{}',
  image_sources text[] not null default '{}',  -- ID ảnh Drive lấy từ Google Sheet
  image_synced  text[],                        -- ID ảnh đã xử lý xong
  image_error   text,
  synced_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists products_artist_idx   on public.products (artist);
create index if not exists products_category_idx on public.products (category);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ---------- Bảng cài đặt shop (1 dòng duy nhất) ----------
create table if not exists public.settings (
  id            integer primary key default 1 check (id = 1),
  shop_name     text not null default 'CKSHOP - ALBUM KPOP',
  tagline       text not null default 'Your K-pop album store',
  messenger_url text not null default 'https://m.me/keropi.ckshop',
  announcement  text not null default '',
  address       text not null default '',
  map_url       text not null default '',
  phone         text not null default '',
  facebook_url  text not null default '',
  tiktok_url    text not null default '',
  instagram_url text not null default '',
  shopee_url    text not null default '',
  sheet_url     text not null default '',
  updated_at    timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ---------- Danh sách email admin ----------
create table if not exists public.admin_emails (
  email text primary key
);

-- Hàm kiểm tra người đang đăng nhập có phải admin không
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_emails
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------- Row Level Security ----------
alter table public.products     enable row level security;
alter table public.settings     enable row level security;
alter table public.admin_emails enable row level security;

-- Ai cũng xem được sản phẩm (trừ sản phẩm ẩn) & cài đặt
drop policy if exists "products_read"  on public.products;
create policy "products_read"  on public.products for select using (hidden = false or public.is_admin());

drop policy if exists "settings_read"  on public.settings;
create policy "settings_read"  on public.settings for select using (true);

-- Chỉ admin được thêm / sửa / xoá
drop policy if exists "products_admin_write" on public.products;
create policy "products_admin_write" on public.products
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings_admin_write" on public.settings;
create policy "settings_admin_write" on public.settings
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- admin_emails: admin chỉ được đọc (thêm/bớt admin làm trong SQL Editor)
drop policy if exists "admin_emails_read" on public.admin_emails;
create policy "admin_emails_read" on public.admin_emails
  for select to authenticated using (public.is_admin());

-- ---------- Quyền truy cập qua API (project Supabase mới không tự cấp) ----------
grant usage on schema public to anon, authenticated, service_role;
grant select on public.products, public.settings to authenticated;
grant select on public.settings to anon;
-- Khách không đọc được tồn kho, mô tả, thông tin đồng bộ
grant select (id, artist, album_name, version, category, price, available, is_new,
              image_path, image_paths, priority, imported_at, hidden, sort_order)
  on public.products to anon;
grant insert, update, delete on public.products to authenticated;
grant update on public.settings to authenticated;
grant select on public.admin_emails to authenticated;
grant all on all tables in schema public to service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- ---------- Storage: bucket ảnh sản phẩm ----------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "product_images_read" on storage.objects;
create policy "product_images_read" on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists "product_images_admin_insert" on storage.objects;
create policy "product_images_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product_images_admin_update" on storage.objects;
create policy "product_images_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product_images_admin_delete" on storage.objects;
create policy "product_images_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- =====================================================================
-- THÊM EMAIL ADMIN: sửa email bên dưới rồi chạy
-- (sau đó tạo user cùng email trong Authentication → Users → Add user)
-- =====================================================================
insert into public.admin_emails (email) values ('nguyenhoangtuminh08@gmail.com') on conflict do nothing;
insert into public.admin_emails (email) values ('Hkhuetu3107@gmail.com') on conflict do nothing;