# CK SHOP — Catalog album K-pop

Next.js 16 + Supabase, chạy trên Vercel tại **https://keropi-ckshop.vercel.app**

- `/` — catalog cho khách: tìm kiếm, lọc theo nghệ sĩ / loại / giá / còn hàng, mục **Hàng mới về**, danh sách yêu thích, nhắn shop qua Messenger.
- `/admin` — trang quản trị: đăng nhập, thêm / sửa / xoá sản phẩm, upload ảnh, bật tắt còn hàng & hàng mới về, sửa thông tin shop.

## Chạy trên máy

```bash
npm install
cp .env.example .env.local   # điền key Supabase
npm run dev                  # http://localhost:3000
```

Chưa có `.env.local` thì trang catalog tự đọc tạm `data/CKSHOP_products.json` (ảnh lấy từ Google Drive) để xem thử giao diện.

## Thiết lập Supabase (làm 1 lần)

1. Tạo project trên https://supabase.com.
2. **SQL Editor** → dán toàn bộ `supabase/schema.sql` → Run.
3. Thêm email admin (SQL Editor):
   ```sql
   insert into public.admin_emails (email) values ('email-cua-ban@gmail.com');
   ```
4. **Authentication → Users → Add user** → tạo user với đúng email trên + mật khẩu (tick *Auto Confirm User*).
5. **Authentication → Sign In / Providers** → tắt *Allow new users to sign up* (chỉ admin được tạo tay).
6. Lấy key ở **Project Settings → API** và điền vào `.env.local`.
7. Chuyển dữ liệu + ảnh lên Supabase:
   ```bash
   npm run seed
   ```
   > ⚠ Chỉ chạy seed **lần đầu**. Chạy lại sẽ ghi đè giá / tình trạng đã sửa trong trang admin bằng dữ liệu trong file JSON.

## Deploy Vercel

1. Đẩy code lên GitHub.
2. Vercel → *Add New Project* → chọn repo → đặt tên project (domain hiện tại: `keropi-ckshop.vercel.app`, đổi trong Settings → Domains).
3. Thêm 3 biến môi trường: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (key bí mật — chỉ server dùng cho tab *Tài khoản*; tuyệt đối không đặt tên bắt đầu bằng `NEXT_PUBLIC_`).
4. Deploy. Mỗi lần push lên nhánh `main`, Vercel tự cập nhật.

## Cấu trúc

```
src/app/page.tsx              Trang catalog (dữ liệu cache, tự làm mới mỗi phút)
src/app/admin/page.tsx        Trang quản trị
src/app/api/revalidate        Admin gọi để làm mới catalog ngay sau khi sửa
src/components/Catalog.tsx    Giao diện catalog (desktop + mobile)
src/components/admin/         Giao diện quản trị
src/lib/                      Kết nối Supabase, kiểu dữ liệu, định dạng
supabase/schema.sql           Bảng, phân quyền (RLS), bucket ảnh
scripts/seed.mjs              Chuyển dữ liệu JSON + ảnh Drive → Supabase
```

## Màu sắc

| Vai trò | Mã |
|---|---|
| Gradient chủ đạo (logo) | `#F06A92 → #F7A05E` |
| Chữ / giá | `#3A2A33` / `#C93D6E` |
| Pastel | `#F8B0C1` `#F8CECE` `#FFDED0` `#F5ECDC` `#CBE6EE` `#B2D0EB` |
