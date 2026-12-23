"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ProductImage } from "./ProductCard";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, ExpandIcon } from "./icons";

type Props = { images: string[]; alt: string; dim?: boolean; badge?: React.ReactNode };

/** Vị trí ảnh đang xem trong một dải ảnh vuốt ngang */
function useSlider(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const onScroll = useCallback(() => {
    const el = ref.current;
    if (el && el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  }, []);
  const go = useCallback(
    (i: number, smooth = true) => {
      const el = ref.current;
      if (!el) return;
      const next = (i + count) % count;
      el.scrollTo({ left: next * el.clientWidth, behavior: smooth ? "smooth" : "instant" });
      setIndex(next);
    },
    [count],
  );
  return { ref, index, onScroll, go };
}

export function Gallery({ images, alt, dim, badge }: Props) {
  const list = images.length ? images : [null];
  const many = list.length > 1;
  const { ref: mainRef, index: mainIndex, onScroll: onMainScroll, go: goMain } = useSlider(list.length);
  const [zoom, setZoom] = useState<number | null>(null);

  return (
    <div className="relative overflow-hidden rounded-[1.6rem] bg-white p-2 shadow-soft">
      <div className="group relative overflow-hidden rounded-[1.2rem]">
        <div
          ref={mainRef}
          onScroll={onMainScroll}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
        >
          {list.map((src, i) => (
            <button
              key={i}
              type="button"
              onClick={() => src && setZoom(i)}
              className="w-full shrink-0 snap-center cursor-zoom-in"
              aria-label={src ? `Phóng to ảnh ${i + 1}` : undefined}
              tabIndex={src ? 0 : -1}
            >
              <ProductImage src={src} alt={`${alt}${many ? ` – ảnh ${i + 1}` : ""}`} className={`aspect-square w-full ${dim ? "grayscale-[50%]" : ""}`} />
            </button>
          ))}
        </div>

        {many && (
          <>
            <ArrowBtn side="left" onClick={() => goMain(mainIndex - 1)} />
            <ArrowBtn side="right" onClick={() => goMain(mainIndex + 1)} />
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
              {list.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full shadow transition-all ${i === mainIndex ? "w-5 bg-white" : "w-1.5 bg-white/60"}`} />
              ))}
            </div>
          </>
        )}
        {list[0] && (
          <span className="pointer-events-none absolute bottom-3 right-3 hidden h-8 w-8 items-center justify-center rounded-full bg-white/85 text-ck-ink shadow sm:flex">
            <ExpandIcon width={16} height={16} />
          </span>
        )}
        {badge}
      </div>

      {many && (
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
          {list.map((src, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goMain(i)}
              aria-label={`Xem ảnh ${i + 1}`}
              aria-current={i === mainIndex}
              className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl ring-2 transition sm:h-16 sm:w-16 ${
                i === mainIndex ? "ring-ck-pink" : "opacity-70 ring-transparent hover:opacity-100"
              }`}
            >
              <ProductImage src={src} alt="" className="h-full w-full" />
            </button>
          ))}
        </div>
      )}

      {zoom !== null && <Lightbox images={list.filter((s): s is string => !!s)} start={zoom} alt={alt} onClose={() => setZoom(null)} />}
    </div>
  );
}

function ArrowBtn({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Ảnh trước" : "Ảnh sau"}
      className={`absolute top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ck-ink opacity-0 shadow-soft transition hover:text-ck-pink group-hover:opacity-100 sm:flex ${
        side === "left" ? "left-2" : "right-2"
      }`}
    >
      {side === "left" ? <ChevronLeftIcon /> : <ChevronRightIcon />}
    </button>
  );
}

function Lightbox({ images, start, alt, onClose }: { images: string[]; start: number; alt: string; onClose: () => void }) {
  const { ref, index, onScroll, go } = useSlider(images.length);

  useEffect(() => {
    go(start, false);
  }, [go, start]);

  useEffect(() => {
    // Chạy trước phím Esc của khung chi tiết để chỉ đóng ảnh phóng to
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === "ArrowRight") go(index + 1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [go, onClose, index]);

  return (
    <div className="fixed inset-0 z-[70] flex animate-fade-in flex-col bg-ck-ink/95" role="dialog" aria-modal="true" aria-label="Xem ảnh">
      <div className="flex items-center justify-between p-3 text-white">
        <span className="px-2 text-sm font-semibold opacity-80">{images.length > 1 ? `${index + 1} / ${images.length}` : ""}</span>
        <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25">
          <CloseIcon />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={ref} onScroll={onScroll} className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto">
          {images.map((src, i) => (
            <div key={i} className="flex h-full w-full shrink-0 snap-center items-center justify-center p-3 sm:p-8" onClick={onClose}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`${alt} – ảnh ${i + 1}`} onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full rounded-2xl object-contain shadow-soft-lg" />
            </div>
          ))}
        </div>
        {images.length > 1 && (
          <>
            <button type="button" onClick={() => go(index - 1)} aria-label="Ảnh trước" className="absolute left-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:flex">
              <ChevronLeftIcon />
            </button>
            <button type="button" onClick={() => go(index + 1)} aria-label="Ảnh sau" className="absolute right-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:flex">
              <ChevronRightIcon />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
