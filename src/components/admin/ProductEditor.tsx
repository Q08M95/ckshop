"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BUCKET, getBrowserClient, imageUrl } from "@/lib/supabase";
import type { ProductRow } from "@/lib/types";
import { categoryLabel } from "@/lib/format";
import { CloseIcon, ImageIcon } from "../icons";
import { Field } from "./AdminApp";
import { compressImage } from "./image";

type Props = {
  initial: ProductRow | null;
  rows: ProductRow[];
  artists: string[];
  categories: string[];
  onClose: () => void;
  onSaved: (row: ProductRow, isNew: boolean) => void;
};

/** Gợi ý mã mới: dùng tiền tố đã có của nghệ sĩ (vd BND-, WISH-) và số lớn nhất + 1 */
function suggestId(artist: string, rows: ProductRow[]): string {
  const same = rows.filter((r) => r.artist === artist);
  const prefixOf = (id: string) => id.replace(/-?\d+$/, "");
  let prefix = "";
  if (same.length) {
    const counts = new Map<string, number>();
    same.forEach((r) => counts.set(prefixOf(r.id), (counts.get(prefixOf(r.id)) ?? 0) + 1));
    prefix = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  } else {
    prefix = artist.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8) || "SP";
  }
  const max = rows
    .filter((r) => prefixOf(r.id) === prefix)
    .reduce((m, r) => Math.max(m, Number(r.id.match(/(\d+)$/)?.[1] ?? 0)), 0);
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

export function ProductEditor({ initial, rows, artists, categories, onClose, onSaved }: Props) {
  const sb = getBrowserClient();
  const isNew = !initial;
  const [form, setForm] = useState<ProductRow>(
    initial ?? {
      id: "",
      artist: "",
      album_name: "",
      version: "",
      category: "ALBUM",
      price: 0,
      available: true,
      is_new: true,
      image_path: null,
      drive_id: null,
      sort_order: Math.min(0, ...rows.map((r) => r.sort_order)) - 1, // hiện lên đầu
    },
  );
  const [idTouched, setIdTouched] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(imageUrl(initial?.image_path));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const autoId = useMemo(() => (isNew && form.artist ? suggestId(form.artist.trim(), rows) : ""), [isNew, form.artist, rows]);
  const effectiveId = isNew && !idTouched ? autoId : form.id;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- xem trước ảnh mới chọn
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const set = <K extends keyof ProductRow>(k: K, v: ProductRow[K]) => setForm((f) => ({ ...f, [k]: v }));

  function pickFile(f: File | undefined | null) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("Vui lòng chọn file ảnh.");
    setError("");
    setFile(f);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const id = effectiveId.trim().toUpperCase();
    if (!id) return setError("Thiếu mã sản phẩm.");
    if (!form.artist.trim() || !form.album_name.trim()) return setError("Cần nhập nghệ sĩ và tên album/sản phẩm.");
    if (isNew && rows.some((r) => r.id === id)) return setError(`Mã ${id} đã tồn tại.`);

    setSaving(true);
    setError("");
    try {
      let image_path = form.image_path;
      if (file) {
        const blob = await compressImage(file);
        const path = `products/${id}-${Date.now()}.webp`;
        const { error: upErr } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
        if (upErr) throw upErr;
        // xoá ảnh cũ trong Storage
        if (form.image_path && !/^https?:/.test(form.image_path)) {
          await sb.storage.from(BUCKET).remove([form.image_path]);
        }
        image_path = path;
      }

      const payload = {
        id,
        artist: form.artist.trim(),
        album_name: form.album_name.trim(),
        version: form.version.trim(),
        category: form.category.trim().toUpperCase() || "ALBUM",
        price: Math.max(0, Math.round(Number(form.price) || 0)),
        available: form.available,
        is_new: form.is_new,
        image_path,
        drive_id: form.drive_id,
        sort_order: form.sort_order,
      };
      const query = isNew
        ? sb.from("products").insert(payload).select().single()
        : sb.from("products").update(payload).eq("id", id).select().single();
      const { data, error: dbErr } = await query;
      if (dbErr) throw dbErr;
      onSaved(data as ProductRow, isNew);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-ck-ink/40 backdrop-blur-sm" onClick={onClose} />
      <form
        onSubmit={save}
        className="scroll-inset relative max-h-[94dvh] w-full animate-sheet-up overflow-y-auto rounded-t-[2rem] bg-ck-cream p-5 shadow-soft-lg sm:max-w-3xl sm:animate-pop-in sm:rounded-[2rem] sm:p-7"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-extrabold">{isNew ? "Thêm sản phẩm" : `Sửa ${initial.id}`}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-soft">
            <CloseIcon />
          </button>
        </div>

        <div className="grid gap-5 sm:grid-cols-[240px_1fr]">
          {/* Ảnh */}
          <div className="mx-auto w-full max-w-[220px] sm:max-w-none">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); pickFile(e.dataTransfer.files?.[0]); }}
              className={`relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed bg-white transition ${
                dragOver ? "border-ck-pink bg-p-blush/40" : "border-ck-line hover:border-p-rose"
              }`}
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-2 p-4 text-sm text-ck-muted">
                  <ImageIcon width={36} height={36} className="text-p-rose" />
                  Bấm hoặc kéo thả ảnh vào đây
                </span>
              )}
            </button>
            <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
            <p className="mt-2 text-center text-xs text-ck-muted">Ảnh tự động thu nhỏ & nén WebP khi lưu</p>
          </div>

          {/* Thông tin */}
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nghệ sĩ *">
                <input className="input" list="artists" required value={form.artist} onChange={(e) => set("artist", e.target.value)} />
                <datalist id="artists">{artists.map((a) => <option key={a} value={a} />)}</datalist>
              </Field>
              <Field label="Mã sản phẩm *">
                <input
                  className="input font-mono uppercase disabled:opacity-60"
                  value={effectiveId}
                  disabled={!isNew}
                  onChange={(e) => { setIdTouched(true); set("id", e.target.value); }}
                  placeholder="VD: ATEEZ-077"
                />
              </Field>
            </div>
            <Field label="Tên album / sản phẩm *">
              <input className="input" required value={form.album_name} onChange={(e) => set("album_name", e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Phiên bản (version)">
                <input className="input" value={form.version} onChange={(e) => set("version", e.target.value)} />
              </Field>
              <Field label="Loại">
                <select className="input" value={form.category} onChange={(e) => set("category", e.target.value)}>
                  {categories.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Giá (VNĐ) *">
              <input
                className="input"
                inputMode="numeric"
                required
                value={form.price ? new Intl.NumberFormat("vi-VN").format(form.price) : ""}
                onChange={(e) => set("price", Number(e.target.value.replace(/\D/g, "")) || 0)}
                placeholder="VD: 450.000"
              />
            </Field>
            <div className="flex flex-wrap gap-3 pt-1">
              <CheckPill label="Còn hàng" checked={form.available} onChange={(v) => set("available", v)} />
              <CheckPill label="Hàng mới về" checked={form.is_new} onChange={(v) => set("is_new", v)} />
            </div>
          </div>
        </div>

        {error && <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-2xl bg-white px-5 py-3 font-semibold shadow-soft">Huỷ</button>
          <button disabled={saving} className="rounded-2xl bg-ck-gradient px-7 py-3 font-bold text-white shadow-soft-lg disabled:opacity-60">
            {saving ? "Đang lưu…" : isNew ? "Thêm sản phẩm" : "Lưu thay đổi"}
          </button>
        </div>
      </form>
    </div>
  );
}

function CheckPill({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`rounded-2xl px-4 py-2.5 text-sm font-bold transition ${checked ? "bg-ck-gradient text-white shadow-soft" : "bg-white text-ck-muted shadow-soft"}`}
    >
      {checked ? "✓ " : ""}{label}
    </button>
  );
}
