import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // DocLite reads Postgres per request for every authenticated page, so the
  // Cache Components prerendering model is disabled to keep route handlers and
  // pages free of mandatory Suspense boundaries.
  cacheComponents: false,
  // Allow the dev server's HMR socket when the app is opened via the LAN URL.
  allowedDevOrigins: ["192.168.1.10"],
  // `POST /api/seed` reads the schema at runtime, so make sure the SQL file is
  // traced into the serverless function bundle.
  outputFileTracingIncludes: {
    "/api/seed": ["./src/db/schema.sql"],
  },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
