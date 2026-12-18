import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { getServerClient, SUPABASE_URL } from "./supabase";

/** Client quyền cao — CHỈ dùng phía server, không bao giờ gửi xuống trình duyệt */
export function getServiceClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL || !key) return null;
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Xác thực người gọi API là admin (dựa trên access token của phiên đăng nhập) */
export async function requireAdmin(req: Request): Promise<User> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Chưa đăng nhập.");
  const sb = getServerClient(token);
  const { data: userData, error } = await sb.auth.getUser(token);
  if (error || !userData.user) throw new HttpError(401, "Phiên đăng nhập không hợp lệ.");
  const { data: isAdmin } = await sb.rpc("is_admin");
  if (isAdmin !== true) throw new HttpError(403, "Không có quyền quản trị.");
  return userData.user;
}

/** Tìm user theo email (danh sách admin nhỏ nên duyệt toàn bộ là đủ) */
export async function findUserByEmail(svc: SupabaseClient, email: string): Promise<User | null> {
  const target = email.toLowerCase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await svc.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === target);
    if (hit) return hit;
    if (data.users.length < 200) break;
  }
  return null;
}
