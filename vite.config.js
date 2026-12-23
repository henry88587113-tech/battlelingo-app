import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { fileURLToPath } from "node:url";
import path from "node:path";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const resolve = (p) => path.resolve(rootDir, p);

// 2026-12-23 정식 도메인(https://battlelingo.com/) 루트에서 서비스된다.
// (예전 GitHub Pages 프로젝트 경로 /battlelingo-app/ 에서는 VITE_BASE 로 덮어썼다.)
const BASE = process.env.VITE_BASE || "/";

export default defineConfig({
  base: BASE,
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react()],
  resolve: {
    alias: [
      // Base44 플랫폼 모듈 → 정적 배포용 로컬 구현
      { find: /^@base44\/sdk$/, replacement: resolve("src/api/sdk.js") },
      { find: /^@tanstack\/react-start\/server$/, replacement: resolve("src/local/start-server-shim.js") },
      { find: /^@tanstack\/react-start$/, replacement: resolve("src/local/start-shim.jsx") },
      { find: /^base44:runtime$/, replacement: resolve("src/local/runtime-shim.js") },
      { find: /^base44:document$/, replacement: resolve("src/local/document-shim.jsx") },
      { find: "@", replacement: resolve("src") },
    ],
  },
  define: {
    "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV || "production"),
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 5000,
  },
  server: { port: 5178, host: true },
  preview: { port: 5178, host: true },
});
