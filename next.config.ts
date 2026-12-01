import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Doküman yükleme (50 MB) ve Excel içe aktarma için
  experimental: { serverActions: { bodySizeLimit: "60mb" } },
};

export default nextConfig;
