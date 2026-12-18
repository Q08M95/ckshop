import { NextResponse } from "next/server";
import { findUserByEmail, getServiceClient, HttpError, requireAdmin } from "@/lib/admin-server";

export type AdminAccount = {
  email: string;
  hasLogin: boolean; // đã có tài khoản đăng nhập trong Supabase Auth
  lastSignInAt: string | null;
  createdAt: string | null;
  isMe: boolean;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  const msg = e instanceof Error ? e.message : String(e);
  return NextResponse.json({ error: msg }, { status: 500 });
}

function service() {
  const svc = getServiceClient();
  if (!svc) {
    throw new HttpError(500, "Server chưa có SUPABASE_SERVICE_ROLE_KEY. Thêm biến này trong Vercel → Settings → Environment Variables rồi Redeploy.");
  }
  return svc;
}

/** Danh sách admin */
export async function GET(req: Request) {
  try {
    const me = await requireAdmin(req);
    const svc = service();
    const { data: rows, error } = await svc.from("admin_emails").select("email").order("email");
    if (error) throw error;

    const { data: list, error: listErr } = await svc.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listErr) throw listErr;
    const byEmail = new Map(list.users.map((u) => [u.email?.toLowerCase() ?? "", u]));

    const accounts: AdminAccount[] = rows.map(({ email }) => {
      const u = byEmail.get(email.toLowerCase());
      return {
        email,
        hasLogin: Boolean(u),
        lastSignInAt: u?.last_sign_in_at ?? null,
        createdAt: u?.created_at ?? null,
        isMe: email.toLowerCase() === me.email?.toLowerCase(),
      };
    });
    return NextResponse.json({ accounts });
  } catch (e) {
    return fail(e);
  }
}

/** Thêm admin: tạo tài khoản đăng nhập (nếu chưa có) + cấp quyền */
export async function POST(req: Request) {
  try {
    await requireAdmin(req);
    const svc = service();
    const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!EMAIL_RE.test(email)) throw new HttpError(400, "Email không hợp lệ.");

    const existing = await findUserByEmail(svc, email);
    let created = false;
    if (!existing) {
      if (password.length < 8) throw new HttpError(400, "Mật khẩu ban đầu cần ít nhất 8 ký tự.");
      const { error } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw new HttpError(400, `Không tạo được tài khoản: ${error.message}`);
      created = true;
    }

    const { data: rows, error: rowsErr } = await svc.from("admin_emails").select("email");
    if (rowsErr) throw rowsErr;
    if (!rows.some((r) => r.email.toLowerCase() === email)) {
      const { error: insErr } = await svc.from("admin_emails").insert({ email });
      if (insErr) throw insErr;
    }

    return NextResponse.json({
      ok: true,
      message: created
        ? `Đã tạo tài khoản và cấp quyền admin cho ${email}.`
        : `${email} đã có tài khoản sẵn — đã cấp quyền admin (giữ nguyên mật khẩu cũ).`,
    });
  } catch (e) {
    return fail(e);
  }
}

/** Gỡ quyền admin + xoá tài khoản đăng nhập */
export async function DELETE(req: Request) {
  try {
    const me = await requireAdmin(req);
    const svc = service();
    const body = (await req.json().catch(() => ({}))) as { email?: string };
    const email = (body.email ?? "").trim().toLowerCase();
    if (!email) throw new HttpError(400, "Thiếu email.");
    if (email === me.email?.toLowerCase()) throw new HttpError(400, "Không thể tự gỡ quyền của chính mình.");

    const { data: rows, error: rowsErr } = await svc.from("admin_emails").select("email");
    if (rowsErr) throw rowsErr;
    if (rows.length <= 1) throw new HttpError(400, "Phải còn ít nhất 1 admin.");
    // so khớp chính xác (không phân biệt hoa thường) rồi xoá đúng dòng đó
    const stored = rows.find((r) => r.email.toLowerCase() === email)?.email;
    if (!stored) throw new HttpError(404, `${email} không nằm trong danh sách admin.`);

    const { error: delErr } = await svc.from("admin_emails").delete().eq("email", stored);
    if (delErr) throw delErr;

    const user = await findUserByEmail(svc, email);
    if (user) {
      const { error } = await svc.auth.admin.deleteUser(user.id);
      if (error) throw new HttpError(500, `Đã gỡ quyền nhưng chưa xoá được tài khoản: ${error.message}`);
    }
    return NextResponse.json({ ok: true, message: `Đã gỡ quyền và xoá tài khoản ${email}.` });
  } catch (e) {
    return fail(e);
  }
}
