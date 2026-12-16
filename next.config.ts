import type { NextConfig } from "next";

const config: NextConfig = {
  // The SQLCipher driver is a native module: load it from node_modules at runtime instead of bundling it.
  serverExternalPackages: ["better-sqlite3-multiple-ciphers"],
};

export default config;
