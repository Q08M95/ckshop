import type { ShopSettings } from "@/lib/types";
import {
  FacebookIcon, InstagramIcon, MapPinIcon, MessengerIcon, PhoneIcon, ShopeeIcon, TikTokIcon,
} from "./icons";

/** "0909 123 456" → "tel:0909123456" */
export function telHref(phone: string) {
  return `tel:${phone.replace(/(?!^\+)[^\d]/g, "")}`;
}

export function mapHref(s: ShopSettings) {
  if (s.mapUrl) return s.mapUrl;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address)}`;
}

export function socialLinks(s: ShopSettings) {
  return [
    { key: "facebook", label: "Facebook", href: s.facebookUrl, Icon: FacebookIcon, cls: "bg-[#e7f0fd] text-[#1877f2]" },
    { key: "messenger", label: "Messenger", href: s.messengerUrl, Icon: MessengerIcon, cls: "bg-p-sky text-p-navy" },
    { key: "instagram", label: "Instagram", href: s.instagramUrl, Icon: InstagramIcon, cls: "bg-p-blush text-ck-rose" },
    { key: "tiktok", label: "TikTok", href: s.tiktokUrl, Icon: TikTokIcon, cls: "bg-ck-ink text-white" },
    { key: "shopee", label: "Shopee", href: s.shopeeUrl, Icon: ShopeeIcon, cls: "bg-[#fff0eb] text-[#ee4d2d]" },
  ].filter((l) => l.href);
}

/** Hàng nút tròn mạng xã hội */
export function SocialButtons({ settings, size = "md" }: { settings: ShopSettings; size?: "sm" | "md" }) {
  const links = socialLinks(settings);
  if (!links.length) return null;
  const box = size === "sm" ? "h-10 w-10 rounded-xl" : "h-11 w-11 rounded-2xl";
  return (
    <div className="flex flex-wrap gap-2">
      {links.map(({ key, label, href, Icon, cls }) => (
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`CK SHOP trên ${label}`}
          title={label}
          className={`flex items-center justify-center shadow-soft transition hover:-translate-y-0.5 ${box} ${cls}`}
        >
          <Icon width={20} height={20} />
        </a>
      ))}
    </div>
  );
}

/** Nút mạng xã hội nhỏ cho thanh đầu trang */
function MiniSocial({ settings }: { settings: ShopSettings }) {
  const links = socialLinks(settings).filter((l) => l.key !== "messenger");
  if (!links.length) return null;
  return (
    <div className="flex items-center gap-1.5">
      {links.map(({ key, label, href, Icon }) => (
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`CK SHOP trên ${label}`}
          title={label}
          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/70 text-ck-rose transition hover:bg-white hover:text-ck-pink"
        >
          <Icon width={15} height={15} />
        </a>
      ))}
    </div>
  );
}

/** Thanh liên hệ trên cùng: địa chỉ · điện thoại · thông báo · mạng xã hội */
export function TopBar({ settings: s }: { settings: ShopSettings }) {
  const hasContact = s.address || s.phone || socialLinks(s).some((l) => l.key !== "messenger");
  if (!hasContact && !s.announcement) return null;
  return (
    <div className="bg-gradient-to-r from-p-blush/80 via-p-peach/80 to-p-sky/70 text-[13px] text-ck-ink">
      {/* Thông báo riêng 1 dòng trên điện thoại */}
      {s.announcement && (
        <p className="border-b border-white/50 px-4 py-1.5 text-center text-xs font-semibold text-ck-rose md:hidden">{s.announcement}</p>
      )}
      <div className="mx-auto flex max-w-7xl items-center gap-x-5 gap-y-1 px-4 py-1.5 sm:px-6">
        {s.address && (
          <a
            href={mapHref(s)}
            target="_blank"
            rel="noopener noreferrer"
            title={s.address}
            className="flex min-w-0 items-center gap-1.5 font-medium hover:text-ck-rose"
          >
            <MapPinIcon width={15} height={15} className="shrink-0 text-ck-rose" />
            <span className="hidden max-w-[22rem] truncate sm:inline">{s.address}</span>
            <span className="sm:hidden">Địa chỉ</span>
          </a>
        )}
        {s.phone && (
          <a href={telHref(s.phone)} className="flex shrink-0 items-center gap-1.5 font-semibold hover:text-ck-rose">
            <PhoneIcon width={15} height={15} className="text-ck-rose" />
            {s.phone}
          </a>
        )}
        {s.announcement && (
          <p className="hidden min-w-0 flex-1 truncate text-center font-semibold text-ck-rose md:block">{s.announcement}</p>
        )}
        <div className="ml-auto shrink-0">
          <MiniSocial settings={s} />
        </div>
      </div>
    </div>
  );
}

/** Chân trang gọn */
export function ShopFooter({ settings: s }: { settings: ShopSettings }) {
  return (
    <footer className="mx-auto mt-16 max-w-7xl px-4 sm:px-6">
      <div className="flex flex-col items-center gap-3 border-t border-ck-line py-6 text-center text-xs text-ck-muted sm:flex-row sm:justify-between sm:text-left">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="" className="h-9 w-9 rounded-xl" />
          <span>© {s.shopName}</span>
        </div>
        <SocialButtons settings={s} size="sm" />
      </div>
    </footer>
  );
}
