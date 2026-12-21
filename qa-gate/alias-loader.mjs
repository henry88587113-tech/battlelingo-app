// node --test 용 "@/" 별칭 로더 — src/ 아래 .js 모듈을 그대로 불러온다.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

function resolveFile(target) {
  if (existsSync(target) && !target.endsWith("/")) {
    try {
      const stat = existsSync(target);
      if (stat) return target;
    } catch {
      /* ignore */
    }
  }
  if (existsSync(`${target}.js`)) return `${target}.js`;
  if (existsSync(`${target}.mjs`)) return `${target}.mjs`;
  if (existsSync(path.join(target, "index.js"))) return path.join(target, "index.js");
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const target = path.join(root, specifier.slice(2));
    const file = resolveFile(target);
    if (file) return nextResolve(pathToFileURL(file).href, context);
  }
  if (specifier.startsWith(".") && context.parentURL && context.parentURL.startsWith("file:")) {
    const baseDir = path.dirname(fileURLToPath(context.parentURL));
    const target = path.resolve(baseDir, specifier);
    if (!/\.(m?js)$/.test(target)) {
      const file = resolveFile(target);
      if (file) return nextResolve(pathToFileURL(file).href, context);
    }
  }
  return nextResolve(specifier, context);
}
