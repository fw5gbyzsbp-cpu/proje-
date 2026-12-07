import type { NextConfig } from "next";

/**
 * Kayıt (server action) isteklerinin kabul edileceği ek adresler.
 * Telefon testi için Cloudflare hızlı tüneli (*.trycloudflare.com) varsayılan olarak açık;
 * kendi alan adınız için EK_IZINLI_ADRESLER="erp.firma.com,..." tanımlayın.
 */
const izinliAdresler = ["*.trycloudflare.com", ...(process.env.EK_IZINLI_ADRESLER?.split(",").map((s) => s.trim()).filter(Boolean) ?? [])];

const nextConfig: NextConfig = {
  // Doküman yükleme (50 MB) ve Excel içe aktarma için
  experimental: { serverActions: { bodySizeLimit: "60mb", allowedOrigins: izinliAdresler } },
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] }];
  },
};

export default nextConfig;
