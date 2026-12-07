import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "İnşaat ERP", template: "%s · İnşaat ERP" },
  description: "Keşif, saha, satın alma ve hakediş yönetimi",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/ikon-192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "İnşaat ERP", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f172a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
