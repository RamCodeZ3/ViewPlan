import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@sim/room-geometry", "@sim/scene-engine", "three"],
};

export default nextConfig;
