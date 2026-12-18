"use client";

import { useEffect, useState } from "react";
import type { Product, ShopSettings } from "@/lib/types";
import { categoryLabel, formatPrice } from "@/lib/format";
import { CheckIcon, CloseIcon, CopyIcon, HeartIcon, MessengerIcon, PhoneIcon } from "./icons";
import { ProductImage } from "./ProductCard";
import { SocialButtons, telHref } from "./ContactInfo";

type Props = {
  product: Product;
  liked: boolean;
  settings: ShopSettings;
  onToggleLike: () => void;
  onClose: () => void;
};

export function productText(p: Product) {
  return `Mình muốn hỏi về: ${p.artist} – ${p.albumName}${p.version ? ` (${p.version})` : ""} – ${formatPrice(p.price)} [Mã ${p.id}]`;
}

export function ProductDetail({ product: p, liked, settings, onToggleLike, onClose }: Props) {
  const messengerUrl = settings.messengerUrl;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  async function copyInfo() {
    try {
      await navigator.clipboard.writeText(productText(p));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* trình duyệt chặn clipboard: bỏ qua */
    }
  }

  async function askShop() {
    await copyInfo();
    window.open(messengerUrl, "_blank", "noopener");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={p.albumName}>
      <div className="absolute inset-0 animate-fade-in bg-ck-ink/40 backdrop-blur-sm" onClick={onClose} />
      <div className="scroll-inset relative max-h-[92dvh] w-full animate-sheet-up overflow-y-auto rounded-t-[2rem] bg-ck-cream shadow-soft-lg sm:max-w-3xl sm:animate-pop-in sm:rounded-[2rem]">
        <div className="sticky top-0 z-10 flex justify-center pt-2.5 sm:hidden">
          <span className="h-1.5 w-12 rounded-full bg-ck-ink/15" />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white text-ck-ink shadow-soft transition hover:text-ck-pink"
        >
          <CloseIcon />
        </button>

        <div className="grid gap-5 p-4 pt-2 sm:grid-cols-2 sm:items-start sm:gap-7 sm:p-7">
          <div className="relative overflow-hidden rounded-[1.6rem] bg-white p-2 shadow-soft">
            <ProductImage
              src={p.image?.replace("sz=w800", "sz=w1200") ?? null}
              alt={`${p.artist} - ${p.albumName}`}
              className={`aspect-square w-full rounded-[1.2rem] ${p.available ? "" : "grayscale-[50%]"}`}
            />
            {p.isNew && (
              <span className="absolute left-5 top-5 rounded-full bg-ck-gradient px-3 py-1 text-xs font-bold text-white shadow">Hàng mới về</span>
            )}
          </div>

          <div className="flex flex-col pb-2">
            <span className="text-xs font-bold uppercase tracking-widest text-ck-rose">{p.artist}</span>
            <h2 className="mt-1 pr-10 text-2xl font-extrabold leading-tight text-ck-ink">{p.albumName}</h2>

            <div className="mt-3 flex flex-wrap gap-2">
              {p.version && (
                <span className="rounded-xl bg-p-peach px-3 py-1 text-sm font-semibold text-ck-ink">{p.version}</span>
              )}
              <span className="rounded-xl bg-p-sky px-3 py-1 text-sm font-semibold text-p-navy">{categoryLabel(p.category)}</span>
              <span
                className={`rounded-xl px-3 py-1 text-sm font-semibold ${
                  p.available ? "bg-emerald-50 text-emerald-700" : "bg-ck-ink/10 text-ck-ink/70"
                }`}
              >
                {p.available ? "Còn hàng" : "Hết hàng"}
              </span>
            </div>

            <div className="mt-5 rounded-2xl bg-white p-4 shadow-soft">
              <span className="text-xs font-medium text-ck-muted">Giá</span>
              <p className="text-3xl font-extrabold text-ck-rose">{formatPrice(p.price)}</p>
              <p className="mt-1 text-xs text-ck-muted">Mã sản phẩm: {p.id}</p>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-ck-muted">
              {p.available
                ? "Nhắn shop qua Messenger để đặt hàng. Thông tin sản phẩm sẽ được tự động sao chép — bạn chỉ cần dán vào khung chat."
                : "Sản phẩm tạm hết hàng. Nhắn shop để hỏi lịch về hàng hoặc đặt trước nhé!"}
            </p>

            <div className="mt-auto flex gap-3 pt-5">
              <button
                type="button"
                onClick={askShop}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-ck-gradient px-5 py-3.5 font-bold text-white shadow-soft-lg transition hover:brightness-105 active:scale-[0.98]"
              >
                <MessengerIcon />
                Nhắn shop
              </button>
              <button
                type="button"
                onClick={copyInfo}
                aria-label="Sao chép thông tin sản phẩm"
                className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-white text-ck-ink shadow-soft transition hover:text-ck-pink"
              >
                {copied ? <CheckIcon className="text-emerald-600" /> : <CopyIcon />}
              </button>
              <button
                type="button"
                onClick={onToggleLike}
                aria-pressed={liked}
                aria-label={liked ? "Bỏ yêu thích" : "Yêu thích"}
                className={`flex h-[52px] w-[52px] items-center justify-center rounded-2xl shadow-soft transition ${
                  liked ? "bg-p-rose text-white" : "bg-white text-ck-pink"
                }`}
              >
                <HeartIcon filled={liked} />
              </button>
            </div>
            {copied && (
              <p className="mt-2 animate-fade-in text-center text-xs font-medium text-emerald-700">
                Đã sao chép thông tin sản phẩm ✓
              </p>
            )}

            {(settings.phone || settings.facebookUrl || settings.instagramUrl || settings.tiktokUrl || settings.shopeeUrl) && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ck-line pt-4">
                {settings.phone ? (
                  <a href={telHref(settings.phone)} className="flex items-center gap-2 text-sm font-semibold text-ck-ink hover:text-ck-rose">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-p-sky text-p-navy"><PhoneIcon width={17} height={17} /></span>
                    {settings.phone}
                  </a>
                ) : <span />}
                <SocialButtons settings={settings} size="sm" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
