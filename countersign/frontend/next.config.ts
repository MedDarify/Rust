import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactCompiler: true,
  // The browser talks to one site only; /api is passed on to the Rust server.
  rewrites: async () => [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://127.0.0.1:8090"}/api/:path*` }],
  turbopack: {
    root: __dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
