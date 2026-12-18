import { revalidatePath, revalidateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/data";
import { NextResponse } from "next/server";
import { getServerClient, hasSupabase } from "@/lib/supabase";

/** Admin gọi sau khi lưu thay đổi để trang catalog cập nhật ngay */
export async function POST(req: Request) {
  if (!hasSupabase) return NextResponse.json({ ok: false }, { status: 400 });

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ ok: false }, { status: 401 });

  const { data, error } = await getServerClient(token).rpc("is_admin");
  if (error || data !== true) return NextResponse.json({ ok: false }, { status: 403 });

  revalidateTag(CATALOG_TAG, { expire: 0 });
  revalidatePath("/");
  return NextResponse.json({ ok: true });
}
