"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { BUCKET, getBrowserClient, hasSupabase, imageUrl } from "@/lib/supabase";
import type { ProductRow, SettingsRow } from "@/lib/types";
import { categoryLabel, formatPrice, normalize } from "@/lib/format";
import { EditIcon, HomeIcon, LogoutIcon, PlusIcon, SearchIcon, TrashIcon } from "../icons";
import { ProductImage } from "../ProductCard";
import { ProductEditor } from "./ProductEditor";
import { AccountsPanel } from "./AccountsPanel";

export type Toast = { kind: "ok" | "err"; text: string } | null;

export function AdminApp() {
  if (!hasSupabase) {
    return (
      <Centered>
        <h1 className="text-xl font-extrabold">Chưa kết nối Supabase</h1>
        <p className="mt-2 text-sm text-ck-muted">
          Thêm <code>NEXT_PUBLIC_SUPABASE_URL</code> và <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> vào biến môi trường rồi chạy lại.
        </p>
      </Centered>
    );
  }
  return <AdminGate />;
}

// ---------------------------------------------------------------------------
// Đăng nhập & kiểm tra quyền
// ---------------------------------------------------------------------------
function AdminGate() {
  const sb = getBrowserClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [sb]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    sb.rpc("is_admin").then(({ data }) => {
      if (!cancelled) setIsAdmin(data === true);
    });
    return () => {
      cancelled = true;
    };
  }, [session, sb]);

  if (session === undefined) return <Centered><p className="text-ck-muted">Đang tải…</p></Centered>;
  if (!session) return <LoginForm />;
  if (isAdmin === null) return <Centered><p className="text-ck-muted">Đang kiểm tra quyền…</p></Centered>;
  if (!isAdmin) {
    return (
      <Centered>
        <h1 className="text-xl font-extrabold">Không có quyền quản trị</h1>
        <p className="mt-2 text-sm text-ck-muted">
          Tài khoản <b>{session.user.email}</b> chưa nằm trong danh sách admin.
        </p>
        <button onClick={() => sb.auth.signOut()} className="mt-5 rounded-2xl bg-ck-gradient px-5 py-2.5 font-bold text-white">
          Đăng xuất
        </button>
      </Centered>
    );
  }
  return <Dashboard session={session} />;
}

function LoginForm() {
  const sb = getBrowserClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error) setError("Sai email hoặc mật khẩu.");
  }

  return (
    <Centered>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.jpg" alt="CK SHOP" className="mx-auto h-16 w-16 rounded-2xl shadow-soft" />
      <h1 className="mt-4 text-2xl font-extrabold">Quản trị CK SHOP</h1>
      <p className="mt-1 text-sm text-ck-muted">Đăng nhập để chỉnh sửa sản phẩm</p>
      <form onSubmit={submit} className="mt-6 space-y-3 text-left">
        <Field label="Email">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
        </Field>
        <Field label="Mật khẩu">
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="input" />
        </Field>
        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
        <button disabled={loading} className="w-full rounded-2xl bg-ck-gradient py-3 font-bold text-white shadow-soft-lg disabled:opacity-60">
          {loading ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>
      </form>
    </Centered>
  );
}

// ---------------------------------------------------------------------------
// Bảng điều khiển
// ---------------------------------------------------------------------------
function Dashboard({ session }: { session: Session }) {
  const sb = getBrowserClient();
  const [tab, setTab] = useState<"products" | "settings" | "accounts">("products");
  const [rows, setRows] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<Toast>(null);
  const [editing, setEditing] = useState<ProductRow | "new" | null>(null);

  const [q, setQ] = useState("");
  const [artist, setArtist] = useState("all");
  const [status, setStatus] = useState<"all" | "in" | "out" | "new">("all");

  const notify = useCallback((t: Toast) => {
    setToast(t);
    setTimeout(() => setToast(null), 3000);
  }, []);

  /** Báo cho trang catalog làm mới dữ liệu */
  const revalidate = useCallback(async () => {
    const { data } = await sb.auth.getSession();
    await fetch("/api/revalidate", {
      method: "POST",
      headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    }).catch(() => {});
  }, [sb]);

  const load = useCallback(async () => {
    const { data, error } = await sb.from("products").select("*").order("sort_order").limit(5000);
    if (error) notify({ kind: "err", text: error.message });
    else setRows(data as ProductRow[]);
    setLoading(false);
  }, [sb, notify]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải dữ liệu lần đầu
    load();
  }, [load]);

  const artists = useMemo(() => [...new Set(rows.map((r) => r.artist))].sort(), [rows]);
  const categories = useMemo(() => [...new Set(["ALBUM", "MERCHANDISE", "LIGHTSTICK", "DVD", ...rows.map((r) => r.category)])], [rows]);

  const filtered = useMemo(() => {
    const nq = normalize(q);
    return rows.filter((r) => {
      if (artist !== "all" && r.artist !== artist) return false;
      if (status === "in" && !r.available) return false;
      if (status === "out" && r.available) return false;
      if (status === "new" && !r.is_new) return false;
      if (nq && !normalize(`${r.id} ${r.artist} ${r.album_name} ${r.version}`).includes(nq)) return false;
      return true;
    });
  }, [rows, q, artist, status]);

  const stats = useMemo(
    () => ({
      total: rows.length,
      inStock: rows.filter((r) => r.available).length,
      out: rows.filter((r) => !r.available).length,
      isNew: rows.filter((r) => r.is_new).length,
    }),
    [rows],
  );

  async function patch(id: string, change: Partial<ProductRow>) {
    const before = rows;
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...change } : r)));
    const { error } = await sb.from("products").update(change).eq("id", id);
    if (error) {
      setRows(before);
      notify({ kind: "err", text: `Lỗi: ${error.message}` });
    } else {
      revalidate();
    }
  }

  async function remove(r: ProductRow) {
    if (!confirm(`Xoá sản phẩm ${r.id} – ${r.artist} ${r.album_name} ${r.version}?\nThao tác này không hoàn tác được.`)) return;
    const { error } = await sb.from("products").delete().eq("id", r.id);
    if (error) return notify({ kind: "err", text: `Lỗi: ${error.message}` });
    if (r.image_path && !/^https?:/.test(r.image_path)) await sb.storage.from(BUCKET).remove([r.image_path]);
    setRows((rs) => rs.filter((x) => x.id !== r.id));
    notify({ kind: "ok", text: `Đã xoá ${r.id}` });
    revalidate();
  }

  function onSaved(saved: ProductRow, isNew: boolean) {
    setRows((rs) => (isNew ? [saved, ...rs] : rs.map((r) => (r.id === saved.id ? saved : r))));
    setEditing(null);
    notify({ kind: "ok", text: isNew ? `Đã thêm ${saved.id}` : `Đã lưu ${saved.id}` });
    revalidate();
  }

  return (
    <div className="min-h-dvh pb-16">
      <header className="bg-ck-gradient shadow-soft">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 text-white sm:px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="" className="h-10 w-10 shrink-0 rounded-xl ring-2 ring-white/60" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-extrabold"><span className="hidden sm:inline">CK SHOP · </span>Quản trị</p>
            <p className="truncate text-[11px] opacity-90">{session.user.email}</p>
          </div>
          <a href="/" target="_blank" aria-label="Xem trang" title="Xem trang" className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-white/20 px-2.5 text-sm font-semibold hover:bg-white/30 sm:px-3">
            <HomeIcon width={17} height={17} /> <span className="hidden sm:inline">Xem trang</span>
          </a>
          <button onClick={() => sb.auth.signOut()} className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-white px-2.5 text-sm font-bold text-ck-pink sm:px-3" aria-label="Đăng xuất" title="Đăng xuất">
            <LogoutIcon width={16} height={16} /> <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mt-5 grid grid-cols-3 rounded-2xl bg-white p-1 shadow-soft sm:inline-grid">
          {(["products", "settings", "accounts"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`whitespace-nowrap rounded-xl px-2 py-2 text-[13px] font-bold transition sm:px-4 sm:text-sm ${tab === t ? "bg-ck-gradient text-white shadow" : "text-ck-muted"}`}
            >
              {t === "products" ? "Sản phẩm" : t === "settings" ? "Cài đặt shop" : "Tài khoản"}
            </button>
          ))}
        </div>

        {tab === "accounts" ? (
          <AccountsPanel session={session} notify={notify} />
        ) : tab === "settings" ? (
          <SettingsForm notify={notify} revalidate={revalidate} />
        ) : (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Tổng sản phẩm" value={stats.total} onClick={() => setStatus("all")} active={status === "all"} />
              <Stat label="Còn hàng" value={stats.inStock} onClick={() => setStatus("in")} active={status === "in"} tone="green" />
              <Stat label="Hết hàng" value={stats.out} onClick={() => setStatus("out")} active={status === "out"} tone="gray" />
              <Stat label="Hàng mới về" value={stats.isNew} onClick={() => setStatus("new")} active={status === "new"} tone="blue" />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <label className="relative w-full sm:w-auto sm:min-w-56 sm:flex-1">
                <SearchIcon width={18} height={18} className="pointer-events-none absolute left-3.5 top-3 text-ck-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm mã, nghệ sĩ, album…" className="input !pl-10" />
              </label>
              <select value={artist} onChange={(e) => setArtist(e.target.value)} className="input min-w-0 flex-1 sm:!w-auto sm:flex-none">
                <option value="all">Tất cả nghệ sĩ</option>
                {artists.map((a) => <option key={a}>{a}</option>)}
              </select>
              <button onClick={() => setEditing("new")} className="flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-ck-gradient px-4 font-bold text-white shadow-soft-lg">
                <PlusIcon width={18} height={18} /> Thêm<span className="hidden sm:inline"> sản phẩm</span>
              </button>
            </div>

            <p className="mt-4 text-sm text-ck-muted">{loading ? "Đang tải…" : `${filtered.length} sản phẩm`}</p>

            <div className="mt-2 overflow-hidden rounded-3xl bg-white shadow-soft">
              <div className="hidden grid-cols-[64px_1fr_120px_110px_90px_88px] gap-3 border-b border-ck-line px-4 py-3 text-xs font-bold uppercase tracking-wider text-ck-muted md:grid">
                <span>Ảnh</span><span>Sản phẩm</span><span className="text-right">Giá</span><span className="text-center">Còn hàng</span><span className="text-center">Mới về</span><span />
              </div>
              <ul className="divide-y divide-ck-line">
                {filtered.map((r) => (
                  <li key={r.id} className="grid grid-cols-[56px_1fr_auto] items-center gap-x-3 gap-y-2.5 px-3 py-3 md:grid-cols-[64px_1fr_120px_110px_90px_88px] md:px-4">
                    <ProductImage src={imageUrl(r.image_path)} alt="" className="h-14 w-14 rounded-xl md:h-16 md:w-16" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-ck-rose">{r.artist} · <span className="text-ck-muted">{r.id}</span></p>
                      <p className="truncate font-semibold">{r.album_name}</p>
                      <p className="truncate text-xs text-ck-muted">
                        {[r.version, r.category !== "ALBUM" ? categoryLabel(r.category) : ""].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                    <span className="hidden text-right font-bold text-ck-rose md:block">{formatPrice(r.price)}</span>
                    <div className="hidden justify-center md:flex">
                      <MiniSwitch checked={r.available} onChange={(v) => patch(r.id, { available: v })} />
                    </div>
                    <div className="hidden justify-center md:flex">
                      <MiniSwitch checked={r.is_new} onChange={(v) => patch(r.id, { is_new: v })} tone="blue" />
                    </div>
                    <div className="flex gap-1 md:justify-end">
                      <IconBtn label="Sửa" onClick={() => setEditing(r)}><EditIcon width={17} height={17} /></IconBtn>
                      <IconBtn label="Xoá" danger onClick={() => remove(r)}><TrashIcon width={17} height={17} /></IconBtn>
                    </div>
                    {/* Hàng giá + công tắc riêng cho điện thoại */}
                    <div className="col-span-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl bg-ck-cream px-3 py-2 md:hidden">
                      <span className="font-bold text-ck-rose">{formatPrice(r.price)}</span>
                      <div className="flex items-center gap-3">
                        <MiniSwitch label="Còn hàng" checked={r.available} onChange={(v) => patch(r.id, { available: v })} />
                        <MiniSwitch label="Mới về" checked={r.is_new} onChange={(v) => patch(r.id, { is_new: v })} tone="blue" />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>

      {editing && (
        <ProductEditor
          initial={editing === "new" ? null : editing}
          rows={rows}
          artists={artists}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}

      {toast && (
        <div
          className={`fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 animate-pop-in rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-soft-lg ${
            toast.kind === "ok" ? "bg-emerald-600" : "bg-red-600"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
function SettingsForm({ notify, revalidate }: { notify: (t: Toast) => void; revalidate: () => void }) {
  const sb = getBrowserClient();
  const [s, setS] = useState<Required<SettingsRow> | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    sb.from("settings").select("*").eq("id", 1).single().then(({ data }) => {
      const r = (data ?? {}) as Partial<SettingsRow>;
      setS({
        id: 1,
        shop_name: r.shop_name ?? "",
        tagline: r.tagline ?? "",
        messenger_url: r.messenger_url ?? "",
        announcement: r.announcement ?? "",
        address: r.address ?? "",
        map_url: r.map_url ?? "",
        phone: r.phone ?? "",
        facebook_url: r.facebook_url ?? "",
        tiktok_url: r.tiktok_url ?? "",
        instagram_url: r.instagram_url ?? "",
        shopee_url: r.shopee_url ?? "",
      });
    });
  }, [sb]);

  if (!s) return <p className="mt-6 text-ck-muted">Đang tải…</p>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    setSaving(true);
    const { id: _id, ...fields } = s;
    void _id;
    const trimmed = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, String(v).trim()]));
    const { error } = await sb.from("settings").update(trimmed).eq("id", 1);
    setSaving(false);
    if (error) {
      const hint = /column/i.test(error.message) ? " — hãy chạy file supabase/fix-02-contact.sql trong SQL Editor" : "";
      notify({ kind: "err", text: error.message + hint });
    } else {
      notify({ kind: "ok", text: "Đã lưu cài đặt" });
      revalidate();
    }
  }

  const upd = (k: keyof SettingsRow) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: e.target.value });
  const url = (k: keyof SettingsRow, label: string, placeholder: string) => (
    <Field label={label}>
      <input className="input" type="url" inputMode="url" placeholder={placeholder} value={String(s[k])} onChange={upd(k)} />
    </Field>
  );

  return (
    <form onSubmit={save} className="mt-5 max-w-3xl space-y-5">
      <Section title="Thông tin chung">
        <Field label="Tên shop"><input className="input" value={s.shop_name} onChange={upd("shop_name")} /></Field>
        <Field label="Khẩu hiệu (hiện dưới logo)"><input className="input" value={s.tagline} onChange={upd("tagline")} /></Field>
        <Field label="Dòng thông báo đầu trang (để trống để ẩn)"><input className="input" value={s.announcement} onChange={upd("announcement")} /></Field>
      </Section>

      <Section title="Liên hệ" note="Hiện ở chân trang và trong khung chi tiết sản phẩm. Để trống mục nào thì mục đó tự ẩn.">
        <Field label="Địa chỉ shop"><input className="input" placeholder="VD: 123 Nguyễn Trãi, Phường…, TP.HCM" value={s.address} onChange={upd("address")} /></Field>
        {url("map_url", "Link Google Maps (không bắt buộc — để trống sẽ tự tìm theo địa chỉ)", "https://maps.app.goo.gl/…")}
        <Field label="Số điện thoại"><input className="input" type="tel" inputMode="tel" placeholder="VD: 0909 123 456" value={s.phone} onChange={upd("phone")} /></Field>
      </Section>

      <Section title="Mạng xã hội">
        <div className="grid gap-4 sm:grid-cols-2">
          {url("messenger_url", "Messenger (nút Nhắn shop)", "https://m.me/…")}
          {url("facebook_url", "Facebook", "https://facebook.com/…")}
          {url("instagram_url", "Instagram", "https://instagram.com/…")}
          {url("tiktok_url", "TikTok", "https://tiktok.com/@…")}
          {url("shopee_url", "Shopee", "https://shopee.vn/…")}
        </div>
      </Section>

      <button disabled={saving} className="rounded-2xl bg-ck-gradient px-6 py-3 font-bold text-white shadow-soft-lg disabled:opacity-60">
        {saving ? "Đang lưu…" : "Lưu cài đặt"}
      </button>
    </form>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-3xl bg-white p-5 shadow-soft sm:p-7">
      <legend className="sr-only">{title}</legend>
      <div>
        <h3 className="text-lg font-extrabold">{title}</h3>
        {note && <p className="mt-0.5 text-sm text-ck-muted">{note}</p>}
      </div>
      {children}
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// UI nhỏ
// ---------------------------------------------------------------------------
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ck-ink/80">{label}</span>
      {children}
    </label>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-p-peach via-ck-cream to-p-sky/60 p-4">
      <div className="w-full max-w-sm rounded-[2rem] bg-white p-7 text-center shadow-soft-lg">{children}</div>
    </div>
  );
}

function Stat({ label, value, onClick, active, tone = "pink" }: { label: string; value: number; onClick: () => void; active: boolean; tone?: "pink" | "green" | "gray" | "blue" }) {
  const tones = { pink: "text-ck-rose", green: "text-emerald-600", gray: "text-ck-muted", blue: "text-p-navy" };
  return (
    <button
      onClick={onClick}
      className={`rounded-3xl bg-white p-4 text-left shadow-soft transition hover:-translate-y-0.5 ${active ? "ring-2 ring-ck-pink" : ""}`}
    >
      <p className="text-xs font-semibold text-ck-muted">{label}</p>
      <p className={`text-2xl font-extrabold ${tones[tone]}`}>{value}</p>
    </button>
  );
}

function MiniSwitch({ checked, onChange, label, tone = "pink" }: { checked: boolean; onChange: (v: boolean) => void; label?: string; tone?: "pink" | "blue" }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-ck-muted"
    >
      <span className={`relative h-6 w-11 rounded-full transition ${checked ? (tone === "blue" ? "bg-p-blue" : "bg-ck-gradient") : "bg-ck-ink/15"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

function IconBtn({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-9 w-9 items-center justify-center rounded-xl bg-ck-cream transition ${danger ? "text-red-500 hover:bg-red-50" : "text-ck-ink hover:bg-p-peach"}`}
    >
      {children}
    </button>
  );
}
