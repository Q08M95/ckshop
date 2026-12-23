import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET } from "./supabase";
import { todayVN } from "./products";

/** Một dòng gửi lên từ Google Apps Script */
export type SheetRow = {
  row: number;
  id: string;
  artist: string;
  album: string;
  version?: string;
  category?: string;
  price?: number | string | null;
  stock?: number | string | null;
  status?: string;
  images?: string[];
  imageErrors?: string[];
  description?: string;
  priority?: number;
  importedAt?: string | null;
  /** Ô tick "Mới về" trong Sheet */
  isNew?: boolean;
};

export type SyncResult = {
  ok: true;
  added: number;
  updated: number;
  unchanged: number;
  /** Sản phẩm đã xoá vì không còn trong Sheet */
  deleted: number;
  /** Đổi từ Ẩn sang hiện */
  restored: number;
  /** Ngày nhập server tự điền, để script ghi ngược vào Sheet */
  dates: Record<string, string>;
  /** Lỗi dữ liệu theo mã sản phẩm */
  issues: Record<string, string>;
  /** Lỗi ảnh theo mã sản phẩm (trạng thái mới nhất) */
  imageIssues: Record<string, string>;
  /** Lỗi ở dòng chưa có mã, theo số dòng trong Sheet */
  rowIssues: Record<number, string>;
  imagesDone: number;
  pending: string[];
};

const MAX_IMAGES = 10;
/** Xoá từ ngần này sản phẩm trong một lần thì phải xác nhận */
const MASS_DELETE = 20;
const STATUSES = ["Còn hàng", "Tạm hết", "Ẩn"];
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;
const DRIVE_ID_RE = /^[A-Za-z0-9_-]{10,}$/;

type DbRow = {
  id: string;
  artist: string;
  album_name: string;
  version: string;
  category: string;
  price: number | null;
  stock: number | null;
  available: boolean;
  hidden: boolean;
  description: string;
  priority: number;
  imported_at: string | null;
  is_new: boolean;
  sort_order: number;
  drive_id: string | null;
  image_path: string | null;
  image_paths: string[] | null;
  image_sources: string[] | null;
  image_synced: string[] | null;
  image_error: string | null;
};

const DB_COLUMNS =
  "id,artist,album_name,version,category,price,stock,available,hidden,description,priority,imported_at,is_new,sort_order,drive_id,image_path,image_paths,image_sources,image_synced,image_error";

function toInt(v: unknown): number | null | "bad" {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[.,\sđ]/g, ""));
  if (!Number.isFinite(n) || n < 0) return "bad";
  return Math.round(n);
}

const clean = (v: unknown, max = 300) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const sameList = (a: string[] | null | undefined, b: string[] | null | undefined) =>
  JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

async function fetchAll(svc: SupabaseClient): Promise<DbRow[]> {
  const out: DbRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await svc.from("products").select(DB_COLUMNS).range(from, from + 999);
    if (error) throw error;
    out.push(...(data as unknown as DbRow[]));
    if (!data || data.length < 1000) return out;
  }
}

// ---------------------------------------------------------------------------
// Bước 1: ghi dữ liệu sản phẩm
// ---------------------------------------------------------------------------
export async function applyRows(svc: SupabaseClient, input: SheetRow[], opts: { allowMassDelete?: boolean } = {}) {
  const today = todayVN();
  const existing = new Map((await fetchAll(svc)).map((r) => [r.id, r]));
  const issues: Record<string, string> = {};
  const rowIssues: Record<number, string> = {};
  const dates: Record<string, string> = {};
  const present = new Set<string>();
  const upserts: Partial<DbRow>[] = [];
  const retryImages: string[] = [];
  let added = 0, updated = 0, unchanged = 0, restored = 0;

  input.forEach((raw, index) => {
    const id = clean(raw.id, 60);
    if (!id) {
      rowIssues[raw.row] = "Thiếu Mã SP";
      return;
    }
    if (present.has(id)) {
      rowIssues[raw.row] = `Mã ${id} bị trùng với một dòng phía trên`;
      return;
    }
    present.add(id);

    const problems: string[] = [];
    if (!ID_RE.test(id)) problems.push("Mã SP chỉ gồm chữ, số, dấu - _ .");
    const artist = clean(raw.artist, 80);
    const album = clean(raw.album, 200);
    if (!artist) problems.push("thiếu Nhóm");
    if (!album) problems.push("thiếu Album");
    const price = toInt(raw.price);
    const stock = toInt(raw.stock);
    if (price === "bad") problems.push("Giá không hợp lệ");
    if (stock === "bad") problems.push("Tồn kho không hợp lệ");
    const status = clean(raw.status) || "Còn hàng";
    if (!STATUSES.includes(status)) problems.push(`Trạng thái "${status}" không hợp lệ`);
    if (problems.length) {
      issues[id] = problems.join(", ");
      return; // giữ nguyên dữ liệu cũ trên web
    }

    const images = [...new Set((raw.images ?? []).map((s) => String(s).trim()).filter((s) => DRIVE_ID_RE.test(s)))].slice(0, MAX_IMAGES);
    if (raw.imageErrors?.length) issues[id] = raw.imageErrors.join("; ");

    const old = existing.get(id);
    let importedAt = /^\d{4}-\d{2}-\d{2}$/.test(raw.importedAt ?? "") ? raw.importedAt! : null;
    if (!importedAt) {
      importedAt = old ? old.imported_at : today;
      if (importedAt) dates[id] = importedAt;
    }

    const next: Partial<DbRow> = {
      id,
      artist,
      album_name: album,
      version: clean(raw.version, 120),
      category: clean(raw.category, 40).toUpperCase() || "ALBUM",
      price: price as number | null,
      stock: stock as number | null,
      available: status === "Còn hàng",
      hidden: status === "Ẩn",
      description: String(raw.description ?? "").trim().slice(0, 2000),
      priority: Number.isFinite(Number(raw.priority)) && raw.priority !== null ? Math.min(3, Math.max(0, Math.round(Number(raw.priority)))) : 2,
      imported_at: importedAt,
      is_new: raw.isNew === true,
      sort_order: index,
      image_sources: images,
      drive_id: images[0] ?? null,
    };

    if (!old) {
      added++;
      upserts.push(next);
      return;
    }
    if (old.hidden && !next.hidden) restored++;
    // Ảnh lỗi lần trước → thử tải lại ở mỗi lần đồng bộ (có thể đã sửa quyền chia sẻ trên Drive)
    if (old.image_error && images.length) retryImages.push(id);
    const changed = (Object.keys(next) as (keyof DbRow)[]).some((k) =>
      Array.isArray(next[k]) ? !sameList(next[k] as string[], old[k] as string[]) : next[k] !== old[k],
    );
    if (changed) {
      updated++;
      upserts.push(next);
    } else unchanged++;
  });

  // Sản phẩm không còn trong Sheet → xoá hẳn (cả ảnh). Muốn tạm ẩn thì chọn Trạng thái "Ẩn".
  const toDelete = [...existing.values()].filter((r) => !present.has(r.id));
  if (!opts.allowMassDelete && toDelete.length >= MASS_DELETE) {
    throw new SyncError(
      409,
      `Lần đồng bộ này sẽ XOÁ ${toDelete.length} sản phẩm khỏi web (${toDelete.slice(0, 5).map((r) => r.id).join(", ")}${toDelete.length > 5 ? "…" : ""}). Đồng bộ đã dừng để tránh xoá nhầm hàng loạt. Kiểm tra lại tab "Sản phẩm".`,
    );
  }

  const stamp = new Date().toISOString();
  for (let i = 0; i < upserts.length; i += 200) {
    const chunk = upserts.slice(i, i + 200).map((r) => ({ ...r, synced_at: stamp }));
    const { error } = await svc.from("products").upsert(chunk, { onConflict: "id" });
    if (error) throw error;
  }
  for (let i = 0; i < retryImages.length; i += 200) {
    const { error } = await svc.from("products").update({ image_synced: null }).in("id", retryImages.slice(i, i + 200));
    if (error) throw error;
  }
  const deleteIds = toDelete.map((r) => r.id);
  for (let i = 0; i < deleteIds.length; i += 200) {
    const { error } = await svc.from("products").delete().in("id", deleteIds.slice(i, i + 200));
    if (error) throw error;
  }
  const files = toDelete.flatMap((r) => [...(r.image_paths ?? []), r.image_path ?? ""]).filter((p) => p && !/^https?:/.test(p));
  const uniqueFiles = [...new Set(files)];
  for (let i = 0; i < uniqueFiles.length; i += 500) {
    await svc.storage.from(BUCKET).remove(uniqueFiles.slice(i, i + 500)); // ảnh sót lại không ảnh hưởng web
  }

  return { added, updated, unchanged, deleted: deleteIds.length, restored, dates, issues, rowIssues, present };
}

// ---------------------------------------------------------------------------
// Bước 2: tải ảnh từ Google Drive → webp → Supabase Storage (theo đợt)
// ---------------------------------------------------------------------------
async function downloadDrive(driveId: string): Promise<Buffer> {
  let last = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await fetch(`https://drive.google.com/thumbnail?id=${driveId}&sz=w1200`, { redirect: "follow" });
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.startsWith("image/")) return Buffer.from(await res.arrayBuffer());
    last = `Drive trả về ${res.status} ${type.split(";")[0]}`;
    await new Promise((r) => setTimeout(r, 800));
  }
  throw new Error(last);
}

async function processProductImages(svc: SupabaseClient, r: DbRow): Promise<string | null> {
  const sources = r.image_sources ?? [];
  const oldPaths = r.image_paths?.length ? r.image_paths : r.image_path ? [r.image_path] : [];
  const known = new Map<string, string>();
  (r.image_synced ?? []).forEach((src, i) => oldPaths[i] && known.set(src, oldPaths[i]));

  const paths: string[] = [];
  const done: string[] = [];
  const failed: string[] = [];
  let reason = "";
  for (const src of sources) {
    const reuse = known.get(src);
    if (reuse) {
      paths.push(reuse);
      done.push(src);
      continue;
    }
    try {
      const input = await downloadDrive(src);
      const webp = await sharp(input)
        .rotate()
        .resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      const path = `products/${r.id}/${src}.webp`;
      const { error } = await svc.storage
        .from(BUCKET)
        .upload(path, webp, { contentType: "image/webp", upsert: true, cacheControl: "31536000" });
      if (error) throw error;
      paths.push(path);
      done.push(src);
    } catch (e) {
      failed.push(src);
      reason ||= e instanceof Error ? e.message : String(e);
    }
  }

  const imageError = failed.length
    ? `${failed.length} ảnh không tải được từ Drive (${reason.slice(0, 80)}) — kiểm tra link và quyền "Bất kỳ ai có đường liên kết"`
    : null;
  const { error } = await svc
    .from("products")
    .update({ image_paths: paths, image_path: paths[0] ?? null, image_synced: sources, image_error: imageError })
    .eq("id", r.id);
  if (error) throw error;

  const stale = oldPaths.filter((p) => p && !paths.includes(p) && !/^https?:/.test(p));
  if (stale.length) await svc.storage.from(BUCKET).remove(stale);
  return imageError;
}

export async function processImages(svc: SupabaseClient, deadline: number) {
  const all = await fetchAll(svc);
  const queue = all.filter((r) => !sameList(r.image_sources, r.image_synced));
  let done = 0;
  let cursor = 0;
  const worker = async () => {
    while (cursor < queue.length && Date.now() < deadline) {
      const r = queue[cursor++];
      await processProductImages(svc, r);
      done++;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const pending = queue.slice(cursor).map((r) => r.id);
  return { done, pending, all };
}

export class SyncError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Lỗi ảnh còn lưu trong DB cho các mã đang có trong Sheet */
export async function imageIssues(svc: SupabaseClient, ids: Set<string>) {
  const out: Record<string, string> = {};
  const { data, error } = await svc.from("products").select("id,image_error").not("image_error", "is", null);
  if (error) throw error;
  for (const r of data ?? []) if (ids.has(r.id) && r.image_error) out[r.id] = r.image_error;
  return out;
}
