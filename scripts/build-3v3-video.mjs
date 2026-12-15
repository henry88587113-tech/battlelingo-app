// 촬영한 프레임 + 캐스터 음성 타임라인으로 720p 생중계 MP4를 만든다.
//   node scripts/build-3v3-video.mjs
// 규격: H.264 Constrained Baseline@3.1 · yuv420p · B프레임 0 · 48kHz AAC · faststart · 1280×720
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const WORK = process.env.WORK || "/workspace/work/bl_main/film3v3";
const OUT = process.env.OUT_FILE || "/workspace/downloads/battlelingo-3v3-english-live-caster.mp4";
const FPS = Number(process.env.FPS || 15);
const WIDTH = 1280;
const HEIGHT = 720;

const timeline = JSON.parse(fs.readFileSync(`${WORK}/timeline.json`, "utf8"));
const T0 = timeline.clickedAt;
const frames = timeline.frames.map((row) => ({ file: `${WORK}/frames/${row.file}`, rel: row.ts - T0 })).filter((row) => fs.existsSync(row.file));
if (!frames.length) throw new Error("프레임이 없습니다");

const lastRel = frames[frames.length - 1].rel;
const durationMs = Math.min(timeline.durationMs || lastRel, lastRel);
const total = Math.floor((durationMs / 1000) * FPS);

const seqDir = `${WORK}/seq`;
fs.rmSync(seqDir, { recursive: true, force: true });
fs.mkdirSync(seqDir, { recursive: true });

// CFR(고정 프레임레이트)로 다시 고르기 — 촬영 시각이 고르지 않아도 재생은 매끄럽게
let cursor = 0;
const picked = [];
for (let index = 0; index < total; index += 1) {
  const target = (index * 1000) / FPS;
  while (cursor + 1 < frames.length && frames[cursor + 1].rel <= target) cursor += 1;
  const source = frames[cursor].file;
  const destination = `${seqDir}/s${String(index).padStart(5, "0")}.jpg`;
  try {
    fs.linkSync(source, destination);
  } catch {
    fs.copyFileSync(source, destination);
  }
  picked.push(frames[cursor].rel);
}
console.log(`frames ${frames.length} → ${total}장 (${(durationMs / 1000).toFixed(1)}초, ${FPS}fps)`);

// 캐스터 성우 음성을 시작 시각에 맞춰 배치
const audio = timeline.audio
  .map((row) => ({ ...row, offset: Math.max(0, row.startAt - T0), file: `${WORK}/audio/${row.file}` }))
  .filter((row) => fs.existsSync(row.file));
console.log("audio", audio.map((row) => `${(row.offset / 1000).toFixed(1)}s ${row.text.slice(0, 40)}`));

const inputs = ["-framerate", String(FPS), "-i", `${seqDir}/s%05d.jpg`];
audio.forEach((row) => {
  inputs.push("-i", row.file);
});
const filters = [];
audio.forEach((row, index) => {
  filters.push(`[${index + 1}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,adelay=${Math.round(row.offset)}|${Math.round(row.offset)},volume=1.0[a${index}]`);
});
const mixInputs = audio.map((_, index) => `[a${index}]`).join("");
filters.push(`${mixInputs}amix=inputs=${audio.length}:normalize=0:dropout_transition=0,apad=whole_dur=${(durationMs / 1000).toFixed(3)}[aout]`);
filters.push(`[0:v]scale=${WIDTH}:${HEIGHT}:flags=lanczos:out_range=tv,setsar=1,format=yuv420p[vout]`);

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const args = [
  "-y",
  ...inputs,
  "-filter_complex",
  filters.join(";"),
  "-map",
  "[vout]",
  "-map",
  "[aout]",
  "-c:v",
  "libx264",
  "-profile:v",
  "baseline",
  "-level",
  "3.1",
  "-bf",
  "0",
  "-pix_fmt",
  "yuv420p",
  "-color_range",
  "tv",
  "-colorspace",
  "bt709",
  "-color_primaries",
  "bt709",
  "-color_trc",
  "bt709",
  "-g",
  String(FPS * 2),
  "-crf",
  "21",
  "-r",
  String(FPS),
  "-c:a",
  "aac",
  "-ar",
  "48000",
  "-ac",
  "2",
  "-b:a",
  "160k",
  "-movflags",
  "+faststart",
  "-shortest",
  OUT,
];
console.log("ffmpeg …");
execFileSync("ffmpeg", args, { stdio: ["ignore", "inherit", "inherit"] });
console.log("done", OUT, fs.statSync(OUT).size, "bytes");
