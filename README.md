# CK SHOP — Catalog album K-pop

Next.js 16 + Supabase, chạy trên Vercel tại **https://keropi-ckshop.vercel.app**

- `/` — catalog cho khách: tìm kiếm, lọc theo nghệ sĩ / loại / giá / còn hàng, mục **Hàng mới về**, danh sách yêu thích, nhắn shop qua Messenger.
- `/admin` — trang quản trị: xem sản phẩm (chỉ đọc), tồn kho, mô tả, lỗi ảnh; sửa thông tin shop; quản lý tài khoản.
- **Sản phẩm được nhập trong Google Sheet** (tab "Sản phẩm") và đồng bộ lên web — xem mục *Đồng bộ từ Google Sheet*.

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
   > ⚠ Chỉ chạy seed **lần đầu**. Sau đó dữ liệu sản phẩm lấy từ Google Sheet.

## Deploy Vercel

1. Đẩy code lên GitHub.
2. Vercel → *Add New Project* → chọn repo → đặt tên project (domain hiện tại: `keropi-ckshop.vercel.app`, đổi trong Settings → Domains).
3. Thêm 4 biến môi trường: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (key bí mật — chỉ server dùng) và `SYNC_SECRET` (mã đồng bộ Sheet, chuỗi ngẫu nhiên ≥ 16 ký tự). Hai key bí mật tuyệt đối không đặt tên bắt đầu bằng `NEXT_PUBLIC_`.
4. Deploy. Mỗi lần push lên nhánh `main`, Vercel tự cập nhật.

## Đồng bộ từ Google Sheet

Tab **"Sản phẩm"** là nguồn dữ liệu duy nhất. Script trong Sheet gửi các dòng lên `/api/sync`; server so sánh theo **Mã SP**, chỉ ghi phần thay đổi, tải ảnh mới từ Drive (chuyển sang WebP). **Xoá dòng trong Sheet = xoá hẳn sản phẩm trên web (cả ảnh)**; muốn tạm ẩn thì chọn Trạng thái *Ẩn*.

### Cài đặt (làm 1 lần)

1. Supabase **SQL Editor** → chạy `supabase/fix-03-sync.sql` (project mới thì `schema.sql` đã gồm sẵn).
2. Tạo mã đồng bộ, ví dụ: `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`
   → thêm `SYNC_SECRET` vào Vercel (*Settings → Environment Variables*) rồi **Redeploy**; thêm cả vào `.env.local` nếu chạy thử trên máy.
3. Trong Sheet: **Tiện ích mở rộng → Apps Script** → dán toàn bộ `scripts/apps-script/Code.gs` → Lưu.
   *Cài đặt dự án* (biểu tượng bánh răng) → **Múi giờ: (GMT+07:00) Bangkok/Hà Nội**.
4. Tải lại Sheet → menu **CK SHOP → Cài đặt kết nối** → dán `SYNC_SECRET` (lần đầu Google sẽ hỏi cấp quyền).
5. **CK SHOP → Đồng bộ lên web**. Lần đầu có nhiều ảnh nên có thể cần bấm vài lần (hoặc bật tự động) đến khi cột *Đồng bộ* hết `⏳`.
6. Tuỳ chọn: **CK SHOP → Bật/Tắt tự động** — chạy mỗi 10 phút, chỉ gửi khi Sheet có thay đổi hoặc còn ảnh chờ.
7. Tuỳ chọn: dán link Sheet vào admin → *Cài đặt → Google Sheet sản phẩm* để có nút *Mở Sheet*.

### Quy ước các cột

| Cột | Ghi chú |
|---|---|
| Mã SP | Bắt buộc, không trùng. Dạng `HỌ-số` (vd `IVE-024`) để gom nhóm |
| Nhóm, Album | Bắt buộc |
| Giá | Để trống → web hiện *Liên hệ* |
| Tồn kho, Mô tả | Chỉ hiện trong admin |
| Trạng thái | *Còn hàng* / *Tạm hết* / *Ẩn* (ẩn khỏi web, vẫn giữ dữ liệu) |
| Ảnh | Link file Drive (nhiều link: mỗi link một dòng — Alt+Enter, hoặc cách nhau dấu phẩy) hoặc link **thư mục** Drive. Ảnh đầu là ảnh bìa, tối đa 10. File/thư mục phải chia sẻ *Bất kỳ ai có đường liên kết* |
| Ưu tiên | Ghim đầu / Cao / Bình thường / Thấp (trống = Bình thường) |
| Mới về | Ô tick. Có tick → hiện ở mục *Hàng mới về* + nhãn *Mới về*; bỏ tick khi không cần nữa (không tự hết hạn). "Thêm sản phẩm cùng họ" tick sẵn |
| Ngày nhập | Trống → tự điền ngày đồng bộ đầu tiên. Dùng để xếp hàng mới hơn lên trước |
| Đồng bộ | Script ghi kết quả: `✓ giờ`, `⏳ Đang xử lý ảnh`, hoặc `⚠ lỗi` |

Thứ tự trên web: còn hàng → ưu tiên → ngày nhập mới hơn → thứ tự dòng trong Sheet.
Nếu một lần đồng bộ sẽ xoá từ 20 sản phẩm trở lên, server dừng lại: bấm tay thì script hỏi xác nhận; chạy tự động thì tiêu đề cột *Đồng bộ* chuyển đỏ kèm ghi chú (chống lỡ tay xoá nhầm).

## Cấu trúc

```
src/app/page.tsx              Trang catalog (dữ liệu cache, tự làm mới mỗi phút)
src/app/admin/page.tsx        Trang quản trị
src/app/api/revalidate        Admin gọi để làm mới catalog ngay sau khi sửa
src/app/api/sync              Nhận dữ liệu từ Google Sheet (src/lib/sync.ts)
scripts/apps-script/Code.gs   Script dán vào Google Sheet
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
