// =====================================================================
// CK SHOP — chuyển dữ liệu từ data/CKSHOP_products.json lên Supabase
//   - Tải ảnh từ Google Drive, thu nhỏ (webp 900px) và upload vào Storage
//   - Upsert sản phẩm + cài đặt shop
// Chạy:  npm run seed            (bỏ qua ảnh đã upload)
//        npm run seed -- --force (upload lại toàn bộ ảnh)
// Cần biến môi trường trong .env.local:
//   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// =====================================================================
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

try {
  process.loadEnvFile(".env.local");
} catch {
  console.error("Không tìm thấy .env.local");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong .env.local");
  process.exit(1);
}

const FORCE = process.argv.includes("--force");
const BUCKET = "product-images";
const NEW_COUNT = 12; // số sản phẩm đầu danh sách được gắn nhãn "Hàng mới về"
const CONCURRENCY = 5;

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

const raw = JSON.parse(await readFile(new URL("../data/CKSHOP_products.json", import.meta.url), "utf8"));
const products = raw.products;
console.log(`Đọc ${products.length} sản phẩm.`);

// ---------- Cài đặt shop ----------
{
  const s = raw.settings ?? {};
  const { error } = await supabase.from("settings").upsert({
    id: 1,
    shop_name: s.shopName ?? "CKSHOP - ALBUM KPOP",
    tagline: s.tagline ?? "",
    messenger_url: s.messengerUrl ?? "",
    announcement: s.announcement ?? "",
  });
  if (error) throw error;
  console.log("✓ Cài đặt shop");
}

// ---------- Ảnh đã có trong bucket ----------
const existing = new Set();
if (!FORCE) {
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(BUCKET).list("products", { limit: 1000, offset });
    if (error) throw error;
    data.forEach((f) => existing.add(f.name));
    if (data.length < 1000) break;
  }
  console.log(`Đã có ${existing.size} ảnh trong Storage.`);
}

async function migrateImage(p) {
  if (!p.driveId) return null;
  const path = `products/${p.id}.webp`;
  if (existing.has(`${p.id}.webp`)) return path;

  const res = await fetch(`https://drive.google.com/thumbnail?id=${p.driveId}&sz=w1200`, { redirect: "follow" });
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) {
    throw new Error(`Drive trả về ${res.status} ${type}`);
  }
  const input = Buffer.from(await res.arrayBuffer());
  const webp = await sharp(input)
    .resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, webp, { contentType: "image/webp", upsert: true, cacheControl: "31536000" });
  if (error) throw error;
  return path;
}

// ---------- Xử lý song song có giới hạn ----------
const rows = new Array(products.length);
const failed = [];
let done = 0;
let cursor = 0;

async function worker() {
  while (cursor < products.length) {
    const i = cursor++;
    const p = products[i];
    let image_path = null;
    for (let attempt = 1; attempt <= 3 && !image_path; attempt++) {
      try {
        image_path = await migrateImage(p);
        break;
      } catch (e) {
        if (attempt === 3) failed.push(`${p.id}: ${e.message}`);
        else await new Promise((r) => setTimeout(r, 1500 * attempt));
      }
    }
    rows[i] = {
      id: p.id,
      artist: p.artist?.trim() ?? "",
      album_name: p.albumName?.trim() ?? "",
      version: p.version?.trim() ?? "",
      category: (p.category ?? "ALBUM").trim().toUpperCase(),
      price: Number(p.price) || 0,
      available: Boolean(p.available),
      is_new: i < NEW_COUNT,
      image_path,
      drive_id: p.driveId ?? null,
      sort_order: i,
    };
    done++;
    if (done % 20 === 0 || done === products.length) console.log(`  ảnh ${done}/${products.length}`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

// ---------- Upsert sản phẩm ----------
for (let i = 0; i < rows.length; i += 100) {
  const { error } = await supabase.from("products").upsert(rows.slice(i, i + 100));
  if (error) throw error;
}
console.log(`✓ Đã lưu ${rows.length} sản phẩm.`);

if (failed.length) {
  console.warn(`⚠ ${failed.length} ảnh lỗi (sản phẩm vẫn được lưu, có thể up ảnh lại trong trang admin hoặc chạy lại script):`);
  failed.forEach((f) => console.warn("   " + f));
}
