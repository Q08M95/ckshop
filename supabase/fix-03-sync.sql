-- =====================================================================
-- CK SHOP — Bổ sung cho đồng bộ từ Google Sheet (chạy 1 lần trong SQL Editor)
-- An toàn khi chạy lại nhiều lần.
-- =====================================================================

-- Giá được phép để trống (web hiện "Liên hệ")
alter table public.products alter column price drop not null;
alter table public.products alter column price drop default;

alter table public.products
  add column if not exists stock         integer check (stock is null or stock >= 0),
  add column if not exists description   text not null default '',
  add column if not exists priority      smallint not null default 2 check (priority between 0 and 3),
  add column if not exists imported_at   date,
  add column if not exists hidden        boolean not null default false,
  add column if not exists image_paths   text[] not null default '{}',
  add column if not exists image_sources text[] not null default '{}',
  add column if not exists image_synced  text[],
  add column if not exists image_error   text,
  add column if not exists synced_at     timestamptz;

-- Ảnh đã chuyển sang Supabase lúc nạp ban đầu: đánh dấu là đã xử lý để không tải lại
update public.products
set image_sources = array[drive_id],
    image_synced  = array[drive_id],
    image_paths   = array[image_path]
where drive_id is not null
  and image_path is not null
  and image_path !~ '^https?:'
  and image_synced is null;

-- Link Google Sheet hiện trong trang quản trị
alter table public.settings add column if not exists sheet_url text not null default '';

-- Khách chỉ thấy sản phẩm không bị ẩn; admin thấy tất cả
drop policy if exists "products_read" on public.products;
create policy "products_read" on public.products
  for select using (hidden = false or public.is_admin());

-- Tồn kho, mô tả và thông tin đồng bộ chỉ dành cho trang quản trị
revoke select on public.products from anon;
grant select (id, artist, album_name, version, category, price, available, is_new,
              image_path, image_paths, priority, imported_at, hidden, sort_order)
  on public.products to anon;
