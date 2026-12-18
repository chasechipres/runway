import type { NextConfig } from "next";

// RUNWAY_STATIC=1 builds the public demo as plain files (for GitHub Pages): demo data only, no server, no API.
const staticDemo = process.env.RUNWAY_STATIC === "1";
if (staticDemo && process.env.RUNWAY_DEMO !== "1") {
  throw new Error("RUNWAY_STATIC=1 builds the public demo, so it needs RUNWAY_DEMO=1: a static build must never hold real data.");
}

const config: NextConfig = {
  // The SQLCipher driver is a native module: load it from node_modules at runtime instead of bundling it.
  serverExternalPackages: ["better-sqlite3-multiple-ciphers"],
  ...(staticDemo && {
    output: "export",
    // GitHub Pages serves a project site under /<repo>, e.g. /runway.
    basePath: process.env.RUNWAY_BASE_PATH || undefined,
    trailingSlash: true,
    images: { unoptimized: true },
  }),
};

export default config;
