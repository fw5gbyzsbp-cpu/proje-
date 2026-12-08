import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Kalibre", template: "%s · Kalibre" },
  description: "Kalibre İnşaat Yönetim Sistemi: keşif, saha, satın alma ve hakediş",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/marka/kalibre-amblem.svg", type: "image/svg+xml" }, { url: "/icons/ikon-192.png", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Kalibre", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#111113" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
