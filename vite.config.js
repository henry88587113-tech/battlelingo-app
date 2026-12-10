import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { fileURLToPath } from "node:url";
import path from "node:path";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const resolve = (p) => path.resolve(rootDir, p);

// GitHub Pages 프로젝트 사이트는 /battlelingo-app/ 아래에서 서비스된다.
// 로컬 미리보기에서는 VITE_BASE=/ 로 덮어쓴다.
const BASE = process.env.VITE_BASE || "/battlelingo-app/";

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
