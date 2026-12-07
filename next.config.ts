import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Doküman yükleme (50 MB) ve Excel içe aktarma için
  experimental: { serverActions: { bodySizeLimit: "60mb" } },
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] }];
  },
};

export default nextConfig;
