import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["heic-convert", "web-push"],
};

export default nextConfig;
