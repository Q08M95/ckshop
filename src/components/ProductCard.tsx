"use client";

import { useState } from "react";
import type { Product } from "@/lib/types";
import { categoryLabel, formatPrice } from "@/lib/format";
import { HeartIcon, ImageIcon } from "./icons";

export function ProductImage({ src, alt, className = "" }: { src: string | null; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-br from-p-peach to-p-blush text-ck-pink/60 ${className}`}>
        <ImageIcon width={36} height={36} />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

type Props = {
  product: Product;
  liked: boolean;
  onToggleLike: () => void;
  onOpen: () => void;
  compact?: boolean;
};

export function ProductCard({ product: p, liked, onToggleLike, onOpen, compact }: Props) {
  const isSpecial = p.category !== "ALBUM";
  return (
    <article
      className={`group relative flex flex-col rounded-3xl bg-white p-2.5 shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-soft-lg sm:p-3 ${
        compact ? "h-full w-40 shrink-0 sm:w-48" : ""
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        className="relative block overflow-hidden rounded-2xl bg-p-sand text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-p-rose"
        aria-label={`Xem ${p.artist} ${p.albumName} ${p.version}`}
      >
        <ProductImage
          src={p.image}
          alt={`${p.artist} - ${p.albumName}${p.version ? ` (${p.version})` : ""}`}
          className={`aspect-square w-full transition duration-500 group-hover:scale-[1.04] ${p.available ? "" : "opacity-60 grayscale-[60%]"}`}
        />
        {p.images.length > 1 && (
          // Ảnh thứ hai hiện khi rê chuột (chỉ máy tính; ảnh ẩn trên điện thoại nên không tải)
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.images[1]}
            alt=""
            aria-hidden
            loading="lazy"
            decoding="async"
            className={`absolute inset-0 hidden aspect-square h-full w-full object-cover opacity-0 transition duration-500 group-hover:scale-[1.04] group-hover:opacity-100 md:block ${p.available ? "" : "grayscale-[60%]"}`}
          />
        )}
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {p.isNew && (
            <span className="rounded-full bg-ck-gradient px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">Mới</span>
          )}
          {isSpecial && (
            <span className="rounded-full bg-p-sky/95 px-2.5 py-0.5 text-[11px] font-semibold text-p-navy shadow-sm">
              {categoryLabel(p.category)}
            </span>
          )}
        </div>
        {!p.available && (
          <span className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-ck-ink/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
            Hết hàng
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={onToggleLike}
        aria-pressed={liked}
        aria-label={liked ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
        className={`absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full shadow-soft transition active:scale-90 sm:right-5 sm:top-5 ${
          liked ? "bg-ck-gradient text-white" : "bg-white/90 text-ck-pink backdrop-blur hover:bg-white"
        }`}
      >
        <HeartIcon width={18} height={18} filled={liked} />
      </button>

      <button type="button" onClick={onOpen} className="flex flex-1 flex-col px-1 pb-1 pt-2.5 text-left focus:outline-none">
        <span className="truncate text-[11px] font-bold uppercase tracking-wider text-ck-rose">{p.artist}</span>
        <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-ck-ink">{p.albumName}</h3>
        {p.version && (
          <span className="mt-1.5 w-fit max-w-full truncate rounded-lg bg-p-peach/70 px-2 py-0.5 text-[11px] font-medium text-ck-ink/80">
            {p.version}
          </span>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2.5">
          <span
            className={`font-extrabold ${p.price == null ? "text-sm" : "text-base"} ${
              p.available ? "text-ck-rose" : p.price == null ? "text-ck-muted" : "text-ck-muted line-through decoration-1"
            }`}
          >
            {formatPrice(p.price)}
          </span>
          {p.available && !compact ? (
            <span className="hidden shrink-0 items-center gap-1 text-[11px] font-medium text-emerald-700 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Còn hàng
            </span>
          ) : null}
        </div>
      </button>
    </article>
  );
}
