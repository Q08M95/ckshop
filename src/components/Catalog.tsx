"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Product, ShopSettings } from "@/lib/types";
import { categoryLabel, normalize } from "@/lib/format";
import { ProductCard } from "./ProductCard";
import { ProductDetail } from "./ProductDetail";
import {
  ArrowUpIcon, ChevronDownIcon, CloseIcon, FilterIcon, HeartIcon, HomeIcon, MessengerIcon, SearchIcon, SparkleIcon,
} from "./icons";

// ---------------------------------------------------------------------------
// Bộ lọc
// ---------------------------------------------------------------------------
const PRICE_RANGES = [
  { id: "all", label: "Tất cả mức giá", min: 0, max: Infinity },
  { id: "u300", label: "Dưới 300.000đ", min: 0, max: 299_999 },
  { id: "300-500", label: "300.000đ – 500.000đ", min: 300_000, max: 500_000 },
  { id: "500-1m", label: "500.000đ – 1.000.000đ", min: 500_001, max: 1_000_000 },
  { id: "o1m", label: "Trên 1.000.000đ", min: 1_000_001, max: Infinity },
] as const;

const SORTS = [
  { id: "default", label: "Mặc định" },
  { id: "price-asc", label: "Giá thấp → cao" },
  { id: "price-desc", label: "Giá cao → thấp" },
  { id: "artist", label: "Nghệ sĩ A → Z" },
] as const;

type Filters = {
  artist: string; // "all" hoặc tên nghệ sĩ
  category: string; // "all" hoặc mã loại
  price: (typeof PRICE_RANGES)[number]["id"];
  inStock: boolean;
  newOnly: boolean;
  sort: (typeof SORTS)[number]["id"];
};

const DEFAULT_FILTERS: Filters = { artist: "all", category: "all", price: "all", inStock: false, newOnly: false, sort: "default" };
const PAGE = 24;
const LIKE_KEY = "ckshop:wishlist";

// ---------------------------------------------------------------------------
// Wishlist lưu trong localStorage
// ---------------------------------------------------------------------------
function useWishlist() {
  const [liked, setLiked] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LIKE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc localStorage sau khi hydrate
      if (raw) setLiked(new Set(JSON.parse(raw)));
    } catch {}
  }, []);
  const toggle = useCallback((id: string) => {
    setLiked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(LIKE_KEY, JSON.stringify([...next]));
      } catch {}
      return next;
    });
  }, []);
  return { liked, toggle };
}

// ---------------------------------------------------------------------------
export function Catalog({ products, settings }: { products: Product[]; settings: ShopSettings }) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [view, setView] = useState<"all" | "wishlist">("all");
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Product | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const { liked, toggle } = useWishlist();
  const listRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setLimit(PAGE);
  };

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 900);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Danh sách nghệ sĩ & loại, kèm số lượng
  const artists = useMemo(() => {
    const m = new Map<string, number>();
    products.forEach((p) => m.set(p.artist, (m.get(p.artist) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [products]);
  const categories = useMemo(() => {
    const m = new Map<string, number>();
    products.forEach((p) => m.set(p.category, (m.get(p.category) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [products]);

  const newArrivals = useMemo(
    () => products.filter((p) => p.isNew).sort((a, b) => Number(b.available) - Number(a.available) || a.sortOrder - b.sortOrder),
    [products],
  );

  const filtered = useMemo(() => {
    const q = normalize(query);
    const range = PRICE_RANGES.find((r) => r.id === filters.price)!;
    const list = products.filter((p) => {
      if (view === "wishlist" && !liked.has(p.id)) return false;
      if (filters.artist !== "all" && p.artist !== filters.artist) return false;
      if (filters.category !== "all" && p.category !== filters.category) return false;
      if (p.price < range.min || p.price > range.max) return false;
      if (filters.inStock && !p.available) return false;
      if (filters.newOnly && !p.isNew) return false;
      if (q && !normalize(`${p.artist} ${p.albumName} ${p.version} ${p.id} ${p.category}`).includes(q)) return false;
      return true;
    });
    const byStock = (a: Product, b: Product) => Number(b.available) - Number(a.available);
    switch (filters.sort) {
      case "price-asc":
        return list.sort((a, b) => byStock(a, b) || a.price - b.price);
      case "price-desc":
        return list.sort((a, b) => byStock(a, b) || b.price - a.price);
      case "artist":
        return list.sort((a, b) => byStock(a, b) || a.artist.localeCompare(b.artist) || a.sortOrder - b.sortOrder);
      default:
        return list.sort((a, b) => byStock(a, b) || a.sortOrder - b.sortOrder);
    }
  }, [products, query, filters, view, liked]);

  const activeCount =
    Number(filters.artist !== "all") + Number(filters.category !== "all") + Number(filters.price !== "all") +
    Number(filters.inStock) + Number(filters.newOnly);
  const isBrowsing = view === "all" && !query && activeCount === 0;

  const resetAll = () => {
    setFilters(DEFAULT_FILTERS);
    setQuery("");
    setView("all");
    setLimit(PAGE);
  };
  const scrollToList = () => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const filterPanel = (
    <FilterPanel
      filters={filters}
      set={set}
      artists={artists}
      categories={categories}
      activeCount={activeCount}
      onReset={() => { setFilters(DEFAULT_FILTERS); setLimit(PAGE); }}
    />
  );

  return (
    <div className="pb-28 lg:pb-12">
      {/* ---------- Thông báo ---------- */}
      {settings.announcement && (
        <div className="bg-p-blush/70 px-4 py-2 text-center text-xs font-semibold text-ck-rose sm:text-sm">
          {settings.announcement}
        </div>
      )}

      {/* ---------- Header ---------- */}
      <div className="z-40 lg:sticky lg:top-0">
      <header className="bg-ck-gradient shadow-soft">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:gap-5 sm:px-6 lg:flex-nowrap">
          <button type="button" onClick={() => { resetAll(); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex shrink-0 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.jpg" alt="CK SHOP" className="h-11 w-11 rounded-2xl shadow-md ring-2 ring-white/60 sm:h-12 sm:w-12" />
            <span className="text-left leading-tight text-white">
              <span className="block text-lg font-extrabold tracking-tight">CK SHOP</span>
              <span className="block text-[11px] font-medium opacity-90">{settings.tagline || "Album K-pop"}</span>
            </span>
          </button>

          <div className="ml-auto flex items-center gap-2 lg:order-last lg:ml-0">
            <button
              type="button"
              onClick={() => { setView(view === "wishlist" ? "all" : "wishlist"); setLimit(PAGE); scrollToList(); }}
              className={`relative flex h-11 items-center gap-2 rounded-2xl px-3 text-sm font-semibold transition ${
                view === "wishlist" ? "bg-white text-ck-pink" : "bg-white/20 text-white hover:bg-white/30"
              }`}
              aria-label="Danh sách yêu thích"
            >
              <HeartIcon filled={view === "wishlist"} />
              <span className="hidden sm:inline">Yêu thích</span>
              {liked.size > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-ck-pink shadow">
                  {liked.size}
                </span>
              )}
            </button>
            <a
              href={settings.messengerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-11 items-center gap-2 rounded-2xl bg-white px-4 text-sm font-bold text-ck-pink shadow-md transition hover:-translate-y-0.5 sm:flex"
            >
              <MessengerIcon /> Nhắn shop
            </a>
          </div>

          <label className="relative flex w-full items-center lg:mx-4 lg:flex-1">
            <SearchIcon className="pointer-events-none absolute left-4 text-ck-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }}
              placeholder="Tìm nghệ sĩ, album, phiên bản…"
              className="h-12 w-full rounded-2xl border-0 bg-white pl-12 pr-14 text-[15px] text-ck-ink shadow-inset outline-none ring-4 ring-transparent transition placeholder:text-ck-muted/80 focus:ring-white/50 lg:pr-4"
            />
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-xl bg-ck-gradient text-white shadow lg:hidden"
              aria-label="Mở bộ lọc"
            >
              <FilterIcon width={18} height={18} />
              {activeCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-ck-ink text-[10px] font-bold">
                  {activeCount}
                </span>
              )}
            </button>
          </label>
        </div>
      </header>

      {/* ---------- Thanh chip nghệ sĩ ---------- */}
      <nav className="border-b border-ck-line/70 bg-ck-cream/85 backdrop-blur-md" aria-label="Nghệ sĩ">
        <div className="no-scrollbar mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-3 sm:px-6">
          <Chip active={filters.artist === "all"} onClick={() => set("artist", "all")}>
            Tất cả <span className="opacity-60">{products.length}</span>
          </Chip>
          {artists.map(([name, count]) => (
            <Chip key={name} active={filters.artist === name} onClick={() => { set("artist", filters.artist === name ? "all" : name); }}>
              {name} <span className="opacity-60">{count}</span>
            </Chip>
          ))}
        </div>
      </nav>
      </div>

      <div className="mx-auto flex max-w-7xl gap-7 px-4 pt-5 sm:px-6 lg:pt-7">
        {/* ---------- Sidebar (desktop) ---------- */}
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-[150px] max-h-[calc(100dvh-170px)] overflow-y-auto rounded-3xl bg-white p-5 shadow-soft no-scrollbar">
            {filterPanel}
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          {/* ---------- Hàng mới về ---------- */}
          {isBrowsing && newArrivals.length > 0 && (
            <section id="moi-ve" className="mb-8">
              <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-p-peach via-p-blush to-p-sky/80 p-4 shadow-soft sm:p-6">
                <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/40 blur-2xl" />
                <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-p-blue/40 blur-3xl" />
                <div className="relative mb-4 flex items-end justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-xs font-bold text-ck-rose">
                      <SparkleIcon width={14} height={14} /> NEW ARRIVALS
                    </span>
                    <h2 className="mt-2 text-2xl font-extrabold text-ck-ink sm:text-3xl">Hàng mới về</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => { set("newOnly", true); scrollToList(); }}
                    className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ck-rose shadow-soft transition hover:-translate-y-0.5"
                  >
                    Xem tất cả
                  </button>
                </div>
                <div className="no-scrollbar relative -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:gap-4 sm:px-6">
                  {newArrivals.map((p) => (
                    <div key={p.id} className="snap-start">
                      <ProductCard product={p} compact liked={liked.has(p.id)} onToggleLike={() => toggle(p.id)} onOpen={() => setSelected(p)} />
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ---------- Danh sách sản phẩm ---------- */}
          <div ref={listRef} className="scroll-mt-4 lg:scroll-mt-[150px]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-ck-ink sm:text-2xl">
                  {view === "wishlist" ? "Yêu thích của bạn" : filters.artist !== "all" ? filters.artist : filters.newOnly ? "Hàng mới về" : "Tất cả sản phẩm"}
                </h2>
                <p className="text-sm text-ck-muted">{filtered.length} sản phẩm</p>
              </div>
              <div className="flex items-center gap-2">
                {(activeCount > 0 || query || view === "wishlist") && (
                  <button type="button" onClick={resetAll} className="rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-ck-rose shadow-soft">
                    Xoá lọc
                  </button>
                )}
                <SortSelect value={filters.sort} onChange={(v) => set("sort", v)} />
              </div>
            </div>

            {filtered.length === 0 ? (
              <EmptyState wishlist={view === "wishlist"} onReset={resetAll} />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 xl:grid-cols-4">
                  {filtered.slice(0, limit).map((p) => (
                    <ProductCard key={p.id} product={p} liked={liked.has(p.id)} onToggleLike={() => toggle(p.id)} onOpen={() => setSelected(p)} />
                  ))}
                </div>
                {limit < filtered.length && (
                  <div className="mt-8 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setLimit((l) => l + PAGE)}
                      className="rounded-full bg-white px-8 py-3 font-semibold text-ck-rose shadow-soft transition hover:-translate-y-0.5 hover:shadow-soft-lg"
                    >
                      Xem thêm ({filtered.length - limit})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* ---------- Footer ---------- */}
      <footer className="mx-auto mt-16 max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col items-center gap-3 rounded-[2rem] bg-white p-6 text-center shadow-soft sm:flex-row sm:text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="" className="h-14 w-14 rounded-2xl" />
          <div className="flex-1">
            <p className="font-extrabold">{settings.shopName}</p>
            <p className="text-sm text-ck-muted">Đặt hàng & hỏi đáp qua Messenger — shop phản hồi nhanh nhất có thể ♡</p>
          </div>
          <a href={settings.messengerUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-2xl bg-ck-gradient px-5 py-3 font-bold text-white shadow-soft-lg">
            <MessengerIcon /> Nhắn shop
          </a>
        </div>
        <p className="py-6 text-center text-xs text-ck-muted">© CK SHOP · Album K-pop</p>
      </footer>

      {/* ---------- Nút lên đầu (desktop) ---------- */}
      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-8 right-8 z-30 hidden h-12 w-12 animate-pop-in items-center justify-center rounded-full bg-white text-ck-pink shadow-soft-lg lg:flex"
          aria-label="Lên đầu trang"
        >
          <ArrowUpIcon />
        </button>
      )}

      {/* ---------- Thanh điều hướng mobile ---------- */}
      <nav className="fixed inset-x-3 bottom-3 z-40 lg:hidden" aria-label="Điều hướng">
        <div className="relative flex items-center justify-around rounded-[1.75rem] bg-white/95 px-2 py-2 shadow-soft-lg backdrop-blur">
          <NavBtn label="Trang chủ" active={isBrowsing} onClick={() => { resetAll(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            <HomeIcon />
          </NavBtn>
          <NavBtn label="Mới về" active={filters.newOnly} onClick={() => { set("newOnly", !filters.newOnly); setView("all"); scrollToList(); }}>
            <SparkleIcon />
          </NavBtn>
          <a
            href={settings.messengerUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Nhắn shop qua Messenger"
            className="-mt-9 flex h-16 w-16 items-center justify-center rounded-[1.4rem] bg-ck-gradient text-white shadow-soft-lg ring-[6px] ring-ck-cream transition active:scale-95"
          >
            <MessengerIcon width={28} height={28} />
          </a>
          <NavBtn label="Yêu thích" active={view === "wishlist"} badge={liked.size} onClick={() => { setView(view === "wishlist" ? "all" : "wishlist"); setLimit(PAGE); scrollToList(); }}>
            <HeartIcon filled={view === "wishlist"} />
          </NavBtn>
          <NavBtn label="Bộ lọc" active={sheetOpen} badge={activeCount} onClick={() => setSheetOpen(true)}>
            <FilterIcon />
          </NavBtn>
        </div>
      </nav>

      {/* ---------- Bottom sheet bộ lọc (mobile) ---------- */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end lg:hidden" role="dialog" aria-modal="true" aria-label="Bộ lọc">
          <div className="absolute inset-0 animate-fade-in bg-ck-ink/40 backdrop-blur-sm" onClick={() => setSheetOpen(false)} />
          <div className="relative max-h-[85dvh] w-full animate-sheet-up overflow-y-auto rounded-t-[2rem] bg-white p-5 pb-8 shadow-soft-lg">
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-ck-ink/15" />
            <button type="button" onClick={() => setSheetOpen(false)} aria-label="Đóng" className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-ck-cream">
              <CloseIcon width={18} height={18} />
            </button>
            {filterPanel}
            <button
              type="button"
              onClick={() => { setSheetOpen(false); scrollToList(); }}
              className="mt-6 w-full rounded-2xl bg-ck-gradient py-3.5 font-bold text-white shadow-soft-lg"
            >
              Xem {filtered.length} sản phẩm
            </button>
          </div>
        </div>
      )}

      {selected && (
        <ProductDetail
          product={selected}
          liked={liked.has(selected.id)}
          messengerUrl={settings.messengerUrl}
          onToggleLike={() => toggle(selected.id)}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Thành phần phụ
// ---------------------------------------------------------------------------
function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
        active ? "bg-ck-gradient text-white shadow-soft" : "bg-white text-ck-ink shadow-[0_2px_10px_-4px_rgb(58_42_51/0.15)] hover:bg-p-peach/60"
      }`}
    >
      {children}
    </button>
  );
}

function NavBtn({ label, active, badge, onClick, children }: { label: string; active: boolean; badge?: number; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex w-14 flex-col items-center gap-0.5 rounded-2xl py-1 text-[10px] font-semibold transition ${active ? "text-ck-pink" : "text-ck-muted"}`}
    >
      {children}
      {label}
      {!!badge && (
        <span className="absolute right-2 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-ck-pink px-1 text-[9px] font-bold text-white">
          {badge}
        </span>
      )}
    </button>
  );
}

function SortSelect({ value, onChange }: { value: Filters["sort"]; onChange: (v: Filters["sort"]) => void }) {
  return (
    <label className="relative">
      <span className="sr-only">Sắp xếp</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as Filters["sort"])}
        className="h-10 appearance-none rounded-full border-0 bg-white pl-4 pr-9 text-sm font-semibold text-ck-ink shadow-soft outline-none focus:ring-4 focus:ring-p-rose/50"
      >
        {SORTS.map((s) => (
          <option key={s.id} value={s.id}>{s.label}</option>
        ))}
      </select>
      <ChevronDownIcon width={16} height={16} className="pointer-events-none absolute right-3 top-3 text-ck-muted" />
    </label>
  );
}

function FilterPanel({
  filters, set, artists, categories, activeCount, onReset,
}: {
  filters: Filters;
  set: <K extends keyof Filters>(k: K, v: Filters[K]) => void;
  artists: [string, number][];
  categories: [string, number][];
  activeCount: number;
  onReset: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-extrabold">Bộ lọc</h3>
        {activeCount > 0 && (
          <button type="button" onClick={onReset} className="text-sm font-semibold text-ck-rose hover:underline">
            Đặt lại
          </button>
        )}
      </div>

      <FilterGroup title="Tình trạng">
        <Toggle label="Chỉ hiện còn hàng" checked={filters.inStock} onChange={(v) => set("inStock", v)} />
        <Toggle label="Chỉ hàng mới về" checked={filters.newOnly} onChange={(v) => set("newOnly", v)} />
      </FilterGroup>

      <FilterGroup title="Loại sản phẩm">
        <div className="flex flex-wrap gap-2">
          <Pill active={filters.category === "all"} onClick={() => set("category", "all")}>Tất cả</Pill>
          {categories.map(([c, n]) => (
            <Pill key={c} active={filters.category === c} onClick={() => set("category", c)}>
              {categoryLabel(c)} <span className="opacity-60">{n}</span>
            </Pill>
          ))}
        </div>
      </FilterGroup>

      <FilterGroup title="Khoảng giá">
        <div className="space-y-1">
          {PRICE_RANGES.map((r) => (
            <Radio key={r.id} name="price" label={r.label} checked={filters.price === r.id} onChange={() => set("price", r.id)} />
          ))}
        </div>
      </FilterGroup>

      <FilterGroup title="Nghệ sĩ">
        <div className="space-y-1">
          <Radio name="artist" label="Tất cả nghệ sĩ" checked={filters.artist === "all"} onChange={() => set("artist", "all")} />
          {artists.map(([a, n]) => (
            <Radio key={a} name="artist" label={a} count={n} checked={filters.artist === a} onChange={() => set("artist", a)} />
          ))}
        </div>
      </FilterGroup>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-xs font-bold uppercase tracking-wider text-ck-muted">{title}</legend>
      {children}
    </fieldset>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl px-3 py-1.5 text-sm font-semibold transition ${active ? "bg-ck-gradient text-white shadow-soft" : "bg-p-sand/70 text-ck-ink hover:bg-p-peach"}`}
    >
      {children}
    </button>
  );
}

function Radio({ name, label, count, checked, onChange }: { name: string; label: string; count?: number; checked: boolean; onChange: () => void }) {
  return (
    <label className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition ${checked ? "bg-p-peach/60 font-semibold" : "hover:bg-ck-cream"}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${checked ? "border-ck-pink" : "border-ck-ink/20"} peer-focus-visible:ring-4 peer-focus-visible:ring-p-rose/50`}>
        {checked && <span className="h-2.5 w-2.5 rounded-full bg-ck-gradient" />}
      </span>
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="text-xs text-ck-muted">{count}</span>}
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5 text-sm font-medium">
      {label}
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition peer-focus-visible:ring-4 peer-focus-visible:ring-p-rose/50 ${checked ? "bg-ck-gradient" : "bg-ck-ink/15"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </span>
    </label>
  );
}

function EmptyState({ wishlist, onReset }: { wishlist: boolean; onReset: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-[2rem] bg-white px-6 py-14 text-center shadow-soft">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-p-blush text-ck-pink">
        {wishlist ? <HeartIcon width={30} height={30} /> : <SearchIcon width={30} height={30} />}
      </div>
      <p className="text-lg font-bold">{wishlist ? "Chưa có sản phẩm yêu thích" : "Không tìm thấy sản phẩm"}</p>
      <p className="mt-1 max-w-sm text-sm text-ck-muted">
        {wishlist ? "Bấm vào trái tim trên sản phẩm để lưu lại đây nhé." : "Thử từ khoá khác hoặc bỏ bớt bộ lọc."}
      </p>
      <button type="button" onClick={onReset} className="mt-5 rounded-full bg-ck-gradient px-6 py-2.5 font-semibold text-white shadow-soft-lg">
        Xem tất cả sản phẩm
      </button>
    </div>
  );
}
