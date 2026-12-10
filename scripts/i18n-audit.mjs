// 다국어(i18n) 누락 점검: src 전체에서 화면에 나갈 수 있는 한글 문자열을 모아
// utils.js DICT/PATTERNS에 없는 것을 리포트한다.
import fs from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";

const ROOT = path.resolve(process.argv[2] || "src");
const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;

// 콘텐츠(문제·지문·정답·FAQ 본문 등)는 번역 대상이 아니다.
const CONTENT_FILES = new Set([
  "lib/questionBank.js",
  "lib/englishBank.js",
  "lib/englishBeginnerBank.js",
  "lib/questionText.js",
  "lib/faq.js",
  "lib/games.js",
  "lib/categories.js",
  "lib/countries.js",
  "lib/ui/accordion.jsx",
  "components/faq/faqStyles.js",
]);

function walkDir(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      walkDir(p, out);
    } else if (/\.(jsx?|tsx?)$/.test(entry.name)) out.push(p);
  }
  return out;
}

// utils.js의 DICT 키와 PATTERNS 추출
const utilsSrc = fs.readFileSync(path.resolve("src/lib/utils.js"), "utf8");
const dictStart = utilsSrc.indexOf("const DICT = {");
const dictEnd = utilsSrc.indexOf("\n};", dictStart);
const dictBody = utilsSrc.slice(dictStart, dictEnd);
const dictKeys = new Set();
for (const m of dictBody.matchAll(/^\s*"((?:[^"\\]|\\.)*)":\s*\[/gm)) {
  dictKeys.add(JSON.parse(`"${m[1]}"`));
}
const patterns = [];
const patStart = utilsSrc.indexOf("const PATTERNS = [");
const patEnd = utilsSrc.indexOf("\n];", patStart);
const patBody = utilsSrc.slice(patStart, patEnd);
for (const m of patBody.matchAll(/\[\s*\/((?:\\.|[^\/\\])+)\/([a-z]*)\s*,/g)) {
  try {
    patterns.push(new RegExp(m[1], m[2]));
  } catch { /* 무시 */ }
}

const squeeze = (t) => t.replace(/\s+/g, " ").trim();
const normKeys = new Set([...dictKeys].map(squeeze));

function covered(text) {
  const core = squeeze(text);
  if (!core) return true;
  if (normKeys.has(core)) return true;
  return patterns.some((re) => re.test(core));
}

const found = new Map(); // text -> { files:Set, kind, count, dynamic }
function add(text, file, line, kind, dynamic = false) {
  const core = squeeze(text);
  if (!core || !HANGUL.test(core)) return;
  if (covered(core)) return;
  const rec = found.get(core) || { files: new Set(), lines: [], kind, count: 0, dynamic };
  rec.files.add(`${file}:${line}`);
  rec.count += 1;
  if (!rec.kind) rec.kind = kind;
  if (dynamic) rec.dynamic = true;
  found.set(core, rec);
}

function extractString(raw, file, line, kind, dynamic) {
  // JSX 줄바꿈으로 이어진 문단은 실제 DOM에서 한 노드로 합쳐지므로 합친 형태도 함께 본다.
  add(raw, file, line, kind, dynamic);
  if (/\n/.test(raw.trim())) {
    // 여러 줄 + 줄바꿈만 있는 문자열은 줄 단위로도 본다.
    for (const part of raw.split(/\n+/)) add(part, file, line, kind, dynamic);
  }
}

const files = walkDir(ROOT);
let scanned = 0;
for (const file of files) {
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  if (CONTENT_FILES.has(rel)) continue;
  const code = fs.readFileSync(file, "utf8");
  if (!HANGUL.test(code)) continue;
  scanned += 1;
  let ast;
  try {
    ast = parse(code, {
      sourceType: "module",
      plugins: ["jsx", "importAttributes", "topLevelAwait", "classProperties", "optionalChaining", "nullishCoalescingOperator"],
      errorRecovery: true,
    });
  } catch (e) {
    console.error("PARSE FAIL", rel, e.message);
    continue;
  }
  const seen = new Set();
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (typeof node.type !== "string") return;
    const line = node.loc ? node.loc.start.line : 0;
    if (node.type === "JSXText") {
      extractString(node.value, rel, line, "jsx");
    } else if (node.type === "StringLiteral") {
      extractString(node.value, rel, line, "string");
    } else if (node.type === "TemplateLiteral") {
      const dynamic = node.expressions.length > 0;
      for (const q of node.quasis) extractString(q.value.cooked ?? q.value.raw, rel, line, dynamic ? "template" : "string", dynamic);
    } else if (node.type === "JSXExpressionContainer") {
      // JSX 안 주석 등은 건너뛴다
    }
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "start" || key === "end" || key === "leadingComments" || key === "trailingComments" || key === "innerComments") continue;
      visit(node[key]);
    }
  };
  visit(ast.program);
}

const rows = [...found.entries()].sort((a, b) => b[1].count - a[1].count);
console.log(`scanned files: ${scanned}, dict keys: ${dictKeys.size}, missing: ${rows.length}`);
const outPath = process.argv[3] || "i18n-missing.json";
fs.writeFileSync(outPath, JSON.stringify(rows.map(([text, r]) => ({ text, count: r.count, kind: r.kind, dynamic: r.dynamic, files: [...r.files] })), null, 1));
console.log("->", outPath);
