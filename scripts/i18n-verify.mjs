#!/usr/bin/env node
// 사전 커버리지 점검: 남아 있는 미번역 항목을 파일별로 알려 준다.
import fs from "node:fs";

const read = (p) => fs.readFileSync(p, "utf8");
const utils = read("src/lib/utils.js");
const extra = read("src/lib/i18n-extra.js");
const ui = read("src/lib/i18n-ui.js");

const squeeze = (t) => t.replace(/\s+/g, " ").trim();

function keysOf(src) {
  const out = [];
  for (const m of src.matchAll(/^\s*"((?:[^"\\]|\\.)*)":\s*\[/gm)) out.push(JSON.parse(`"${m[1]}"`));
  return out;
}
const dict = new Set([...keysOf(extra), ...keysOf(ui), ...keysOf(utils.slice(utils.indexOf("const DICT = {"), utils.indexOf("\n};", utils.indexOf("const DICT = {"))))].map(squeeze));

const patSrc = utils.slice(utils.indexOf("const PATTERNS = ["));
const patterns = [];
for (const m of patSrc.matchAll(/\[\s*\/((?:\\.|[^\/\\])+)\/([a-z]*)\s*,/g)) {
  try { patterns.push(new RegExp(m[1], m[2])); } catch { /* skip */ }
}

const rows = JSON.parse(read("i18n-missing.json"));
const missing = rows.filter((r) => {
  const core = squeeze(r.text);
  if (dict.has(core)) return false;
  return !patterns.some((re) => re.test(core));
});
const byFile = new Map();
for (const r of missing) {
  for (const f of r.files) {
    const file = f.split(":")[0];
    if (!byFile.has(file)) byFile.set(file, []);
    byFile.get(file).push(r.text);
  }
}
console.log(`미번역 잔여 ${missing.length}건 / ${byFile.size}개 파일`);
for (const [f, texts] of [...byFile.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 25)) {
  console.log(`\n${f} (${texts.length})`);
  texts.slice(0, 6).forEach((t) => console.log("   ", t.slice(0, 80)));
}
