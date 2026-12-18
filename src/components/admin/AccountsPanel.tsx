"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getBrowserClient } from "@/lib/supabase";
import type { AdminAccount } from "@/app/api/admin/users/route";
import { PlusIcon, TrashIcon } from "../icons";
import type { Toast } from "./AdminApp";
import { Field } from "./AdminApp";

const MIN_LEN = 8;

function randomPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const buf = new Uint32Array(12);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join("");
}

function formatDate(iso: string | null) {
  if (!iso) return "Chưa đăng nhập lần nào";
  return new Date(iso).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
}

export function AccountsPanel({ session, notify }: { session: Session; notify: (t: Toast) => void }) {
  return (
    <div className="mt-5 grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:items-start">
      <ChangePassword session={session} notify={notify} />
      <AdminList notify={notify} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Đổi mật khẩu
// ---------------------------------------------------------------------------
function ChangePassword({ session, notify }: { session: Session; notify: (t: Toast) => void }) {
  const sb = getBrowserClient();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (next.length < MIN_LEN) return setError(`Mật khẩu mới cần ít nhất ${MIN_LEN} ký tự.`);
    if (next !== confirm) return setError("Hai lần nhập mật khẩu mới không khớp.");
    if (next === current) return setError("Mật khẩu mới phải khác mật khẩu hiện tại.");

    setSaving(true);
    // Xác minh mật khẩu hiện tại trước khi đổi
    const { error: verifyErr } = await sb.auth.signInWithPassword({ email: session.user.email ?? "", password: current });
    if (verifyErr) {
      setSaving(false);
      return setError("Mật khẩu hiện tại không đúng.");
    }
    const { error: updErr } = await sb.auth.updateUser({ password: next });
    setSaving(false);
    if (updErr) return setError(updErr.message);
    setCurrent("");
    setNext("");
    setConfirm("");
    notify({ kind: "ok", text: "Đã đổi mật khẩu" });
  }

  const type = show ? "text" : "password";
  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl bg-white p-5 shadow-soft sm:p-7">
      <div>
        <h3 className="text-lg font-extrabold">Đổi mật khẩu</h3>
        <p className="mt-0.5 break-all text-sm text-ck-muted">Tài khoản: {session.user.email}</p>
      </div>
      <Field label="Mật khẩu hiện tại">
        <input className="input" type={type} required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label={`Mật khẩu mới (ít nhất ${MIN_LEN} ký tự)`}>
        <input className="input" type={type} required minLength={MIN_LEN} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label="Nhập lại mật khẩu mới">
        <input className="input" type={type} required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <label className="flex cursor-pointer items-center gap-2 text-sm text-ck-muted">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-4 w-4 accent-ck-pink" />
        Hiện mật khẩu
      </label>
      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}
      <button disabled={saving} className="rounded-2xl bg-ck-gradient px-6 py-3 font-bold text-white shadow-soft-lg disabled:opacity-60">
        {saving ? "Đang đổi…" : "Đổi mật khẩu"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 2–4. Danh sách / thêm / gỡ admin
// ---------------------------------------------------------------------------
function AdminList({ notify }: { notify: (t: Toast) => void }) {
  const sb = getBrowserClient();
  const [accounts, setAccounts] = useState<AdminAccount[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  const api = useCallback(
    async (method: "GET" | "POST" | "DELETE", body?: unknown) => {
      const { data } = await sb.auth.getSession();
      const res = await fetch("/api/admin/users", {
        method,
        headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? `Lỗi ${res.status}`);
      return json;
    },
    [sb],
  );

  const load = useCallback(async () => {
    try {
      const { accounts } = await api("GET");
      setAccounts(accounts);
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải danh sách lần đầu
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setAddError("");
    setAdding(true);
    try {
      const { message } = await api("POST", { email, password });
      notify({ kind: "ok", text: message });
      setEmail("");
      setPassword("");
      await load();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : String(err));
    } finally {
      setAdding(false);
    }
  }

  async function remove(a: AdminAccount) {
    if (!confirm(`Gỡ quyền admin và XOÁ tài khoản đăng nhập của ${a.email}?\nNgười này sẽ không đăng nhập được nữa.`)) return;
    setBusyEmail(a.email);
    try {
      const { message } = await api("DELETE", { email: a.email });
      notify({ kind: "ok", text: message });
      await load();
    } catch (err) {
      notify({ kind: "err", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusyEmail(null);
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <section className="rounded-3xl bg-white p-5 shadow-soft sm:p-7">
        <h3 className="text-lg font-extrabold">Tài khoản quản trị</h3>
        <p className="mt-0.5 text-sm text-ck-muted">Những email dưới đây đăng nhập được vào trang này.</p>

        {loadError ? (
          <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{loadError}</p>
        ) : !accounts ? (
          <p className="mt-4 text-sm text-ck-muted">Đang tải…</p>
        ) : (
          <ul className="mt-4 divide-y divide-ck-line">
            {accounts.map((a) => (
              <li key={a.email} className="flex items-center gap-3 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-p-peach text-sm font-extrabold uppercase text-ck-rose">
                  {a.email[0]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-2 font-semibold">
                    <span className="truncate">{a.email}</span>
                    {a.isMe && <span className="shrink-0 rounded-full bg-p-sky px-2 py-0.5 text-[11px] font-bold text-p-navy">Bạn</span>}
                  </p>
                  <p className="text-xs text-ck-muted">
                    {a.hasLogin ? `Đăng nhập gần nhất: ${formatDate(a.lastSignInAt)}` : "⚠ Chưa có tài khoản đăng nhập — thêm lại bên dưới để tạo"}
                  </p>
                </div>
                {!a.isMe && (
                  <button
                    type="button"
                    onClick={() => remove(a)}
                    disabled={busyEmail === a.email}
                    aria-label={`Gỡ ${a.email}`}
                    title="Gỡ quyền & xoá tài khoản"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ck-cream text-red-500 transition hover:bg-red-50 disabled:opacity-50"
                  >
                    <TrashIcon width={17} height={17} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <form onSubmit={add} className="space-y-4 rounded-3xl bg-white p-5 shadow-soft sm:p-7">
        <div>
          <h3 className="text-lg font-extrabold">Thêm admin</h3>
          <p className="mt-0.5 text-sm text-ck-muted">
            Tạo tài khoản đăng nhập ngay. Gửi email + mật khẩu ban đầu cho người đó, rồi nhắc họ vào đây đổi mật khẩu.
          </p>
        </div>
        <Field label="Email">
          <input className="input" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={`Mật khẩu ban đầu (ít nhất ${MIN_LEN} ký tự)`}>
          <div className="flex gap-2">
            <input className="input font-mono" type="text" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button
              type="button"
              onClick={() => setPassword(randomPassword())}
              className="shrink-0 rounded-2xl bg-ck-cream px-3 text-sm font-semibold text-ck-ink transition hover:bg-p-peach"
            >
              Tạo ngẫu nhiên
            </button>
          </div>
        </Field>
        {addError && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{addError}</p>}
        <button disabled={adding} className="flex items-center gap-1.5 rounded-2xl bg-ck-gradient px-6 py-3 font-bold text-white shadow-soft-lg disabled:opacity-60">
          <PlusIcon width={18} height={18} /> {adding ? "Đang thêm…" : "Thêm admin"}
        </button>
      </form>
    </div>
  );
}
