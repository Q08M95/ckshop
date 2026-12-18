-- Chạy file này trong Supabase → SQL Editor (sửa lỗi permission denied + thêm admin)

-- ---------- Quyền truy cập qua API (project Supabase mới không tự cấp) ----------
grant usage on schema public to anon, authenticated, service_role;
grant select on public.products, public.settings to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant update on public.settings to authenticated;
grant select on public.admin_emails to authenticated;
grant all on all tables in schema public to service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;

insert into public.admin_emails (email) values ('nguyenhoangtuminh08@gmail.com') on conflict do nothing;
insert into public.admin_emails (email) values ('Hkhuetu3107@gmail.com') on conflict do nothing;
