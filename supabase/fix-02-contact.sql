-- Chạy file này trong Supabase → SQL Editor
-- Thêm thông tin liên hệ & mạng xã hội cho shop

alter table public.settings
  add column if not exists address       text not null default '',
  add column if not exists map_url       text not null default '',
  add column if not exists phone         text not null default '',
  add column if not exists facebook_url  text not null default '',
  add column if not exists tiktok_url    text not null default '',
  add column if not exists instagram_url text not null default '',
  add column if not exists shopee_url    text not null default '';
