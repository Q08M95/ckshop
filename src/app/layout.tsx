import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://keropi-ckshop.vercel.app"),
  title: "CK SHOP — Album K-pop chính hãng",
  description: "Catalog album, lightstick và merch K-pop của CK SHOP. Xem giá, tình trạng hàng và nhắn shop qua Messenger.",
  openGraph: {
    title: "CK SHOP — Album K-pop",
    description: "Album, lightstick, merch K-pop. Nhắn shop qua Messenger để đặt hàng.",
    images: ["/logo.jpg"],
    locale: "vi_VN",
    type: "website",
  },
  icons: { icon: "/logo.jpg", apple: "/logo.jpg" },
};

export const viewport: Viewport = {
  themeColor: "#f06a92",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${beVietnam.variable} antialiased`}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
