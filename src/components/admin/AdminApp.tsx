"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getBrowserClient, hasSupabase, imageUrl, rowImagePaths } from "@/lib/supabase";
import { DEFAULT_PRIORITY, isNewFrom, PRIORITY_LABELS } from "@/lib/products";
import type { ProductRow, SettingsRow } from "@/lib/types";
import { categoryLabel, formatPrice, normalize } from "@/lib/format";
import { HomeIcon, LogoutIcon, SearchIcon, SheetIcon } from "../icons";
import { ProductImage } from "../ProductCard";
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
  const [now, setNow] = useState(0);
  const [sheetUrl, setSheetUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<Toast>(null);

  const [q, setQ] = useState("");
  const [artist, setArtist] = useState("all");
  const [status, setStatus] = useState<"all" | "in" | "out" | "new" | "hidden" | "issue">("all");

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
    setLoading(true);
    const [{ data, error }, settings] = await Promise.all([
      sb.from("products").select("*").order("sort_order").limit(5000),
      sb.from("settings").select("sheet_url").eq("id", 1).maybeSingle(),
    ]);
    if (error) notify({ kind: "err", text: error.message });
    else setRows(data as ProductRow[]);
    setSheetUrl((settings.data as { sheet_url?: string } | null)?.sheet_url ?? "");
    setNow(Date.now());
    setLoading(false);
  }, [sb, notify]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải dữ liệu lần đầu
    load();
  }, [load]);

  const artists = useMemo(() => [...new Set(rows.map((r) => r.artist))].sort(), [rows]);
  const isNew = useCallback((r: ProductRow) => isNewFrom(r.imported_at, now), [now]);

  const filtered = useMemo(() => {
    const nq = normalize(q);
    return rows.filter((r) => {
      if (artist !== "all" && r.artist !== artist) return false;
      if (status !== "hidden" && r.hidden) return false;
      if (status === "hidden" && !r.hidden) return false;
      if (status === "in" && !r.available) return false;
      if (status === "out" && r.available) return false;
      if (status === "new" && !isNew(r)) return false;
      if (status === "issue" && !r.image_error) return false;
      if (nq && !normalize(`${r.id} ${r.artist} ${r.album_name} ${r.version} ${r.description ?? ""}`).includes(nq)) return false;
      return true;
    });
  }, [rows, q, artist, status, isNew]);

  const stats = useMemo(() => {
    const shown = rows.filter((r) => !r.hidden);
    return {
      total: shown.length,
      inStock: shown.filter((r) => r.available).length,
      out: shown.filter((r) => !r.available).length,
      isNew: shown.filter(isNew).length,
      hidden: rows.length - shown.length,
      issues: shown.filter((r) => r.image_error).length,
    };
  }, [rows, isNew]);

  const lastSync = useMemo(() => rows.reduce<string | null>((m, r) => (r.synced_at && (!m || r.synced_at > m) ? r.synced_at : m), null), [rows]);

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
            <div className="mt-5 flex flex-col gap-3 rounded-3xl bg-p-sky/60 p-4 sm:flex-row sm:items-center sm:p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-p-navy shadow-soft">
                <SheetIcon />
              </span>
              <div className="min-w-0 flex-1 text-sm text-p-navy">
                <p className="font-bold">Sản phẩm được quản lý trong Google Sheet</p>
                <p className="opacity-80">
                  Thêm, sửa, ẩn sản phẩm ở tab &quot;Sản phẩm&quot;, rồi chọn menu CK SHOP → Đồng bộ lên web (hoặc chờ tự đồng bộ).
                  {lastSync && <> Lần đồng bộ gần nhất: <b>{formatDateTime(lastSync)}</b>.</>}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {sheetUrl && (
                  <a href={sheetUrl} target="_blank" rel="noopener noreferrer" className="flex h-10 items-center rounded-2xl bg-white px-4 text-sm font-bold text-p-navy shadow-soft">
                    Mở Sheet
                  </a>
                )}
                <button onClick={load} className="flex h-10 items-center rounded-2xl bg-white/60 px-4 text-sm font-semibold text-p-navy">
                  Tải lại
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 lg:grid-cols-6">
              <Stat label="Đang hiện" value={stats.total} onClick={() => setStatus("all")} active={status === "all"} />
              <Stat label="Còn hàng" value={stats.inStock} onClick={() => setStatus("in")} active={status === "in"} tone="green" />
              <Stat label="Hết hàng" value={stats.out} onClick={() => setStatus("out")} active={status === "out"} tone="gray" />
              <Stat label="Mới về" value={stats.isNew} onClick={() => setStatus("new")} active={status === "new"} tone="blue" />
              <Stat label="Đang ẩn" value={stats.hidden} onClick={() => setStatus("hidden")} active={status === "hidden"} tone="gray" />
              <Stat label="Lỗi ảnh" value={stats.issues} onClick={() => setStatus("issue")} active={status === "issue"} tone="red" />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <label className="relative w-full sm:w-auto sm:min-w-56 sm:flex-1">
                <SearchIcon width={18} height={18} className="pointer-events-none absolute left-3.5 top-3 text-ck-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm mã, nghệ sĩ, album, mô tả…" className="input !pl-10" />
              </label>
              <select value={artist} onChange={(e) => setArtist(e.target.value)} className="input min-w-0 flex-1 sm:!w-auto sm:flex-none">
                <option value="all">Tất cả nghệ sĩ</option>
                {artists.map((a) => <option key={a}>{a}</option>)}
              </select>
            </div>

            <p className="mt-4 text-sm text-ck-muted">{loading ? "Đang tải…" : `${filtered.length} sản phẩm`}</p>

            <div className="mt-2 overflow-hidden rounded-3xl bg-white shadow-soft">
              <div className="hidden grid-cols-[64px_1fr_110px_64px_104px] gap-3 border-b border-ck-line px-4 py-3 text-xs font-bold uppercase tracking-wider text-ck-muted md:grid">
                <span>Ảnh</span><span>Sản phẩm</span><span className="text-right">Giá</span><span className="text-center">Kho</span><span className="text-center">Trạng thái</span>
              </div>
              <ul className="divide-y divide-ck-line">
                {filtered.slice(0, 300).map((r) => {
                  const imgs = rowImagePaths(r);
                  const meta = [
                    r.version,
                    r.category !== "ALBUM" ? categoryLabel(r.category) : "",
                    (r.priority ?? DEFAULT_PRIORITY) !== DEFAULT_PRIORITY ? `Ưu tiên: ${PRIORITY_LABELS[r.priority ?? DEFAULT_PRIORITY]}` : "",
                    r.imported_at ? `Nhập ${formatDate(r.imported_at)}` : "",
                  ].filter(Boolean);
                  return (
                    <li key={r.id} className={`grid grid-cols-[56px_1fr] items-center gap-x-3 gap-y-2.5 px-3 py-3 md:grid-cols-[64px_1fr_110px_64px_104px] md:px-4 ${r.hidden ? "opacity-60" : ""}`}>
                      <div className="relative">
                        <ProductImage src={imageUrl(imgs[0])} alt="" className="h-14 w-14 rounded-xl md:h-16 md:w-16" />
                        {imgs.length > 1 && (
                          <span className="absolute -bottom-1 -right-1 rounded-full bg-ck-ink px-1.5 text-[10px] font-bold text-white">{imgs.length}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-ck-rose">
                          {r.artist} · <span className="text-ck-muted">{r.id}</span>
                          {isNew(r) && <span className="ml-1.5 rounded-full bg-p-blue/40 px-1.5 py-px text-[10px] text-p-navy">Mới về</span>}
                        </p>
                        <p className="truncate font-semibold">{r.album_name}</p>
                        <p className="truncate text-xs text-ck-muted">{meta.join(" · ") || "—"}</p>
                        {r.description && <p className="mt-0.5 line-clamp-2 text-xs italic text-ck-ink/70">{r.description}</p>}
                        {r.image_error && <p className="mt-0.5 text-xs font-medium text-red-600">{r.image_error}</p>}
                      </div>
                      <span className="hidden text-right font-bold text-ck-rose md:block">{formatPrice(r.price)}</span>
                      <span className="hidden text-center font-semibold md:block">{r.stock ?? "—"}</span>
                      <div className="hidden justify-center md:flex"><StatusPill row={r} /></div>
                      {/* Hàng giá + trạng thái riêng cho điện thoại */}
                      <div className="col-span-2 flex items-center justify-between gap-3 rounded-2xl bg-ck-cream px-3 py-2 md:hidden">
                        <span className="font-bold text-ck-rose">{formatPrice(r.price)}</span>
                        <span className="text-xs font-semibold text-ck-muted">Kho: {r.stock ?? "—"}</span>
                        <StatusPill row={r} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              {filtered.length > 300 && (
                <p className="border-t border-ck-line px-4 py-3 text-center text-sm text-ck-muted">
                  Đang hiện 300 / {filtered.length} sản phẩm. Dùng ô tìm kiếm hoặc lọc theo nghệ sĩ để xem các sản phẩm còn lại.
                </p>
              )}
            </div>
          </>
        )}
      </div>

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

function StatusPill({ row }: { row: ProductRow }) {
  const [label, cls] = row.hidden
    ? ["Ẩn", "bg-ck-ink text-white"]
    : row.available
      ? ["Còn hàng", "bg-emerald-50 text-emerald-700"]
      : ["Tạm hết", "bg-ck-ink/10 text-ck-ink/70"];
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{label}</span>;
}

function formatDate(d: string) {
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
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
        sheet_url: r.sheet_url ?? "",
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
      const hint = /column/i.test(error.message) ? " — hãy chạy file supabase/fix-03-sync.sql trong SQL Editor" : "";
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

      <Section title="Google Sheet sản phẩm" note="Hiện nút Mở Sheet ở tab Sản phẩm. Sheet vẫn chỉ mở được bằng tài khoản Google đã được chia sẻ quyền.">
        {url("sheet_url", "Link Google Sheet", "https://docs.google.com/spreadsheets/d/…")}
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

function Stat({ label, value, onClick, active, tone = "pink" }: { label: string; value: number; onClick: () => void; active: boolean; tone?: "pink" | "green" | "gray" | "blue" | "red" }) {
  const tones = { pink: "text-ck-rose", green: "text-emerald-600", gray: "text-ck-muted", blue: "text-p-navy", red: "text-red-600" };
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
