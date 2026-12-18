"use client";

import { useEffect, useRef, useState } from "react";

const ChevronLeft = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m15 6-6 6 6 6" />
  </svg>
);
const ChevronRight = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

type Props = {
  children: React.ReactNode;
  /** class cho khung ngoài (định vị nút mũi tên) */
  className?: string;
  /** class cho vùng cuộn (flex, gap, padding…) */
  scrollerClassName?: string;
  label?: string;
};

/**
 * Vùng cuộn ngang dùng được trên máy tính:
 * lăn chuột dọc → cuộn ngang, kéo bằng chuột, nút mũi tên hai đầu.
 * Trên điện thoại vẫn vuốt bình thường.
 */
export function HScroll({ children, className = "", scrollerClassName = "", label }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef({ active: false, moved: false, startX: 0, startLeft: 0 });

  // Cập nhật trạng thái nút mũi tên
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      setCanLeft(el.scrollLeft > 4);
      setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  // Lăn chuột dọc → cuộn ngang (chỉ khi còn chỗ để cuộn, nếu không thì để trang cuộn bình thường)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      const goingRight = e.deltaY > 0;
      if ((goingRight && el.scrollLeft >= max - 1) || (!goingRight && el.scrollLeft <= 0)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Kéo bằng chuột
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !ref.current) return;
    drag.current = { active: true, moved: false, startX: e.clientX, startLeft: ref.current.scrollLeft };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d.active || !ref.current) return;
    const dx = e.clientX - d.startX;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      setDragging(true);
      ref.current.setPointerCapture(e.pointerId);
    }
    if (d.moved) ref.current.scrollLeft = d.startLeft - dx;
  };
  const endDrag = () => {
    drag.current.active = false;
    if (dragging) setDragging(false);
  };
  // Nếu vừa kéo thì chặn cú click (để không mở nhầm sản phẩm / chọn nhầm chip)
  const onClickCapture = (e: React.MouseEvent) => {
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.moved = false;
    }
  };

  const scrollByPage = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.75, behavior: "smooth" });
  };

  const fade =
    canLeft && canRight
      ? "[mask-image:linear-gradient(90deg,transparent,#000_48px,#000_calc(100%-48px),transparent)]"
      : canRight
        ? "[mask-image:linear-gradient(90deg,#000_calc(100%-48px),transparent)]"
        : canLeft
          ? "[mask-image:linear-gradient(90deg,transparent,#000_48px)]"
          : "";

  return (
    <div className={`group/hs relative ${className}`}>
      <div
        ref={ref}
        role={label ? "group" : undefined}
        aria-label={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
        className={`no-scrollbar overflow-x-auto overscroll-x-contain ${fade} ${
          dragging ? "cursor-grabbing select-none [scroll-snap-type:none]" : "md:cursor-grab"
        } ${scrollerClassName}`}
      >
        {children}
      </div>

      {canLeft && (
        <button
          type="button"
          onClick={() => scrollByPage(-1)}
          aria-label="Cuộn sang trái"
          className="absolute left-1 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-ck-ink shadow-soft-lg transition hover:text-ck-pink md:flex"
        >
          <ChevronLeft />
        </button>
      )}
      {canRight && (
        <button
          type="button"
          onClick={() => scrollByPage(1)}
          aria-label="Cuộn sang phải"
          className="absolute right-1 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-ck-ink shadow-soft-lg transition hover:text-ck-pink md:flex"
        >
          <ChevronRight />
        </button>
      )}
    </div>
  );
}
