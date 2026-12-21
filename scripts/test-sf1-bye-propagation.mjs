// 4강 SF-1 양쪽 무효 부전승 전파 시뮬레이션 실행기.
// 실제 소스(tournamentScheduler.server.js · tournament.server.js)를 esbuild 로 묶어
// 외부 부작용 모듈(firebase·rtdb·team.server·serverClock)만 인메모리 스텁으로 바꿔 실행한다.
// 실행: node scripts/test-sf1-bye-propagation.mjs
import esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import fs from "node:fs";
import { execSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const tmpDir = path.resolve(root, "..", "tmp");
fs.mkdirSync(tmpDir, { recursive: true });
const outfile = path.join(tmpDir, `sf1-bye-propagation-sim-${Date.now()}.mjs`);

// SIM_OLD=1: 패치 전(HEAD) 스케줄러로 같은 시뮬레이션을 돌려 근본 원인(정지)을 재현한다.
let oldSchedulerFile = "";
if (process.env.SIM_OLD === "1") {
  oldSchedulerFile = path.join(tmpDir, "old-tournamentScheduler.server.js");
  fs.writeFileSync(oldSchedulerFile, execSync("git show HEAD:src/lib/tournamentScheduler.server.js", { cwd: root, encoding: "utf8" }));
}

const STUBS = {
  "@/lib/firebase": `
    export async function rtdbGet() { return null; }
    export async function rtdbUpdate() { return null; }
    export async function rtdbSet() { return null; }
    export async function rtdbRemove() { return null; }
    export async function rtdbTransaction() { return { committed: true }; }
    export async function rtdbOnDisconnectCancel() { return null; }
    export async function rtdbOnDisconnectRemove() { return null; }
  `,
  "@/lib/firebase.server": `export function firebaseWebConfig() { return {}; }`,
  "@/lib/team.server": `export async function reconcileTeamMembersFor() { return null; }`,
  "@/lib/rtdbArena": `
    export function roomPath(code) { return String(code || ""); }
    export async function pushRoomFinished() { return null; }
  `,
  "@/lib/serverClock": `
    let testNow = Date.now();
    export function setTestNow(value) { testNow = Number(value); return testNow; }
    export function serverNow() { return testNow; }
    export function serverOffset() { return 0; }
    export function serverNowIso() { return new Date(testNow).toISOString(); }
    export async function ensureServerClock() { return 0; }
  `,
};

const plugin = {
  name: "sim-resolve",
  setup(build) {
    build.onResolve({ filter: /^@\// }, (args) => {
      if (args.path === "@/lib/tournamentScheduler.server" && oldSchedulerFile) return { path: oldSchedulerFile };
      if (STUBS[args.path] !== undefined) return { path: args.path, namespace: "sim-stub" };
      const base = path.join(root, "src", args.path.slice(2));
      for (const ext of ["", ".js", ".jsx", "/index.js", "/index.jsx"]) {
        if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return { path: base + ext };
      }
      return { path: base };
    });
    build.onResolve({ filter: /^@base44\// }, (args) => ({
      path: path.join(root, "src", "api", "sdk.js"),
    }));
    build.onLoad({ filter: /.*/, namespace: "sim-stub" }, (args) => ({
      contents: STUBS[args.path],
      loader: "js",
      resolveDir: root,
    }));
  },
};

await esbuild.build({
  entryPoints: [path.join(root, "qa-gate", "bye-propagation-sim.mjs")],
  bundle: true,
  format: "esm",
  platform: "node",
  outfile,
  plugins: [plugin],
  logLevel: "warning",
});

const mod = await import(pathToFileURL(outfile).href);
const result = await mod.runAll();
fs.rmSync(outfile, { force: true });

console.log(`\n=== SF-1 양쪽 무효 부전승 전파 시뮬레이션 — ${result.pass ? "PASS ✅" : "FAIL ❌"} ===`);
console.log(`검사 ${result.totalChecks}개 중 실패 ${result.failedChecks}개\n`);
for (const s of result.scenarios) {
  console.log(`${s.pass ? "✅" : "❌"} ${s.name} — 검사 ${s.checks}개${s.failures.length ? ` · 실패 ${s.failures.length}` : ""}`);
  for (const f of s.failures) console.log(`    ✗ ${f}`);
  if (s.champion !== undefined) console.log(`    champion = ${JSON.stringify(s.champion)}`);
  if (s.finalMatches) {
    for (const m of s.finalMatches) {
      console.log(`    ${m.key.padEnd(7)} | ${String(m.status).padEnd(8)} | ${String(m.result || "-").padEnd(12)} | ${String(m.winner || "-").padEnd(10)} | A=${m.a || "-"} | B=${m.b || "-"}`);
    }
  }
  console.log("");
}
if (oldSchedulerFile) fs.rmSync(oldSchedulerFile, { force: true });
process.exit(result.pass ? 0 : 1);
