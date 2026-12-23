import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { CATALOG_TAG } from "@/lib/data";
import { getServiceClient } from "@/lib/admin-server";
import { applyRows, imageIssues, processImages, SyncError, type SheetRow, type SyncResult } from "@/lib/sync";

/** Vercel cắt request sau thời gian này; ảnh được xử lý tiếp ở lần gọi sau */
export const maxDuration = 60;
const IMAGE_BUDGET_MS = 40_000;

function authorized(req: Request): boolean {
  const secret = process.env.SYNC_SECRET ?? "";
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (secret.length < 16 || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

/**
 * Google Apps Script gọi để đồng bộ tab "Sản phẩm".
 * Body: { rows: SheetRow[] }  — ghi dữ liệu rồi xử lý ảnh trong thời gian cho phép
 *       { imagesOnly: true }  — chỉ xử lý tiếp ảnh còn chờ
 */
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ ok: false, error: "Sai mã đồng bộ (SYNC_SECRET)." }, { status: 401 });
  const svc = getServiceClient();
  if (!svc) return NextResponse.json({ ok: false, error: "Server chưa có SUPABASE_SERVICE_ROLE_KEY." }, { status: 500 });

  const started = Date.now();
  let body: { rows?: SheetRow[]; imagesOnly?: boolean; allowMassDelete?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Dữ liệu gửi lên không phải JSON." }, { status: 400 });
  }

  try {
    const result: SyncResult = {
      ok: true, added: 0, updated: 0, unchanged: 0, deleted: 0, restored: 0,
      dates: {}, issues: {}, imageIssues: {}, rowIssues: {}, imagesDone: 0, pending: [],
    };
    let present: Set<string> | null = null;

    if (!body.imagesOnly) {
      if (!Array.isArray(body.rows) || body.rows.length === 0) {
        return NextResponse.json({ ok: false, error: "Không có dòng sản phẩm nào." }, { status: 400 });
      }
      if (body.rows.length > 5000) {
        return NextResponse.json({ ok: false, error: "Quá nhiều dòng (tối đa 5000)." }, { status: 400 });
      }
      const applied = await applyRows(svc, body.rows, { allowMassDelete: body.allowMassDelete === true });
      present = applied.present;
      Object.assign(result, {
        added: applied.added, updated: applied.updated, unchanged: applied.unchanged,
        deleted: applied.deleted, restored: applied.restored,
        dates: applied.dates, rowIssues: applied.rowIssues,
      });
      result.issues = applied.issues;
    }

    const images = await processImages(svc, started + IMAGE_BUDGET_MS);
    result.imagesDone = images.done;
    result.pending = images.pending;

    const ids = present ?? new Set(images.all.filter((r) => !r.hidden).map((r) => r.id));
    result.imageIssues = await imageIssues(svc, ids);

    if (result.added || result.updated || result.deleted || result.restored || result.imagesDone) {
      revalidateTag(CATALOG_TAG, { expire: 0 });
      revalidatePath("/");
    }
    return NextResponse.json(result);
  } catch (e) {
    const status = e instanceof SyncError ? e.status : 500;
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
