// Render a Remotion reel to ../Export/<client>/ - the Remotion twin of "Make Reels.bat".
//
//   npm run make -- <client> <reel> [--no-music] [--draft] [--frames=0-90]
//
//   --no-music   also render <reel>_no-music.mp4 (add a trending sound in the Instagram app)
//   --draft      fast low-quality preview (half size, no loudness pass)
//   --frames=a-b render only part of the reel (draft checks)
//
// Output: Export/<client>/<reel>.mp4, <reel>.jpg (cover) and .work/<client>/<reel>/sheet.jpg (contact sheet for QA).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, WS, findProjects, syncAll } from "./sync.mjs";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")).map((a) => a.split("=")[0]));
const opt = (k) => args.find((a) => a.startsWith(`${k}=`))?.split("=")[1];
const [client, reel] = args.filter((a) => !a.startsWith("--"));

if (!client || !reel) {
  console.log("Usage: npm run make -- <client> <reel> [--no-music] [--draft] [--frames=a-b]\n\nReels:");
  for (const p of findProjects()) console.log(`  ${p.client} ${p.reel}`);
  process.exit(1);
}
const id = `${client}--${reel}`;
if (!findProjects().some((p) => p.client === client && p.reel === reel)) {
  console.error(`No project src/projects/${client}/${reel}.tsx`);
  process.exit(1);
}

const CLI = path.join(WS, "node_modules", "@remotion", "cli", "remotion-cli.js");
const run = (cmd, a, label, tries = 1) => {
  for (let i = 1; i <= tries; i++) {
    console.log(`\n==> ${label}${i > 1 ? ` (retry ${i - 1})` : ""}`);
    const r = spawnSync(cmd, a, { stdio: "inherit", cwd: WS });
    if (r.status === 0) return;
  }
  console.error(`FAILED: ${label}`);
  process.exit(1);
};
const ffprobe = (file, entries) =>
  spawnSync("ffprobe", ["-v", "error", "-show_entries", entries, "-of", "default=nw=1:nk=1", file], { encoding: "utf8" }).stdout.trim();

syncAll({ client, reel });
const outDir = path.join(ROOT, "Export", client);
const work = path.join(ROOT, ".work", client, reel);
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(work, { recursive: true });

const draft = flags.has("--draft");
const frames = opt("--frames");
const base = path.join(outDir, draft ? `${reel}_draft` : reel);
const common = ["src/index.ts", id, ...(draft ? ["--scale=0.5", "--crf=26"] : []), ...(frames ? [`--frames=${frames}`] : [])];

const variants = [{ file: `${base}.mp4`, props: {} }];
if (flags.has("--no-music")) variants.push({ file: `${base}_no-music.mp4`, props: { noMusic: true } });

const t0 = Date.now();
for (const v of variants) {
  const tmp = path.join(work, "render.mp4");
  run("node", [CLI, "render", ...common, tmp, `--props=${JSON.stringify(v.props)}`], `render ${path.basename(v.file)}`, 2);
  if (draft || frames) { fs.copyFileSync(tmp, v.file); continue; }
  // loudness: -14 LUFS / -1 dBTP (Instagram, YouTube), two-pass loudnorm
  const m = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", tmp, "-af", "loudnorm=I=-14:TP=-1:LRA=11:print_format=json", "-f", "null", "-"], { encoding: "utf8" });
  const j = JSON.parse(m.stderr.slice(m.stderr.lastIndexOf("{"), m.stderr.lastIndexOf("}") + 1));
  const ln = `loudnorm=I=-14:TP=-1:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
  run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-c:v", "copy", "-af", `${ln},aresample=48000`, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", v.file],
    `loudness -14 LUFS (was ${Number(j.input_i).toFixed(1)})`);
}

// cover image + QA contact sheet (2 frames a second)
const main = variants[0].file;
if (!frames) {
  const coverSec = Number(opt("--cover") ?? 0) || 1;
  spawnSync("ffmpeg", ["-y", "-v", "error", "-ss", String(coverSec), "-i", main, "-frames:v", "1", "-q:v", "2", `${base}.jpg`]);
  spawnSync("ffmpeg", ["-y", "-v", "error", "-i", main, "-vf", "fps=2,scale=216:-2,tile=10x6", "-frames:v", "1", "-q:v", "3", path.join(work, "sheet.jpg")]);
}

const dur = Number(ffprobe(main, "format=duration")).toFixed(2);
const size = (fs.statSync(main).size / 1048576).toFixed(1);
console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${path.relative(ROOT, main)} (${dur} s, ${size} MB)`);
if (!frames) console.log(`Contact sheet: ${path.relative(ROOT, path.join(work, "sheet.jpg"))}`);
