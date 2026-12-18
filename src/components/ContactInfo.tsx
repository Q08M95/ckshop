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

/** Khối liên hệ đầy đủ ở chân trang */
export function ShopFooter({ settings: s }: { settings: ShopSettings }) {
  return (
    <footer id="lien-he" className="mx-auto mt-16 max-w-7xl scroll-mt-40 px-4 sm:px-6">
      <div className="grid gap-6 rounded-[2rem] bg-white p-6 shadow-soft sm:p-8 md:grid-cols-[1.2fr_1fr_auto] md:items-center">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="" className="h-16 w-16 shrink-0 rounded-2xl" />
          <div>
            <p className="text-lg font-extrabold">{s.shopName}</p>
            <p className="text-sm text-ck-muted">Đặt hàng & hỏi đáp qua Messenger — shop phản hồi nhanh nhất có thể ♡</p>
          </div>
        </div>

        {(s.address || s.phone) && (
          <ul className="space-y-2.5 text-sm">
            {s.address && (
              <li>
                <a href={mapHref(s)} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-p-peach text-ck-rose">
                    <MapPinIcon width={18} height={18} />
                  </span>
                  <span className="pt-2 leading-snug group-hover:text-ck-rose group-hover:underline">{s.address}</span>
                </a>
              </li>
            )}
            {s.phone && (
              <li>
                <a href={telHref(s.phone)} className="group flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-p-sky text-p-navy">
                    <PhoneIcon width={18} height={18} />
                  </span>
                  <span className="font-semibold group-hover:text-ck-rose group-hover:underline">{s.phone}</span>
                </a>
              </li>
            )}
          </ul>
        )}

        <div className="flex flex-col gap-3 md:items-end">
          <span className="text-xs font-bold uppercase tracking-wider text-ck-muted">Theo dõi CK SHOP</span>
          <SocialButtons settings={s} />
        </div>
      </div>
      <p className="py-6 text-center text-xs text-ck-muted">© CK SHOP · Album K-pop</p>
    </footer>
  );
}
