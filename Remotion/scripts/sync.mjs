// Prepares the Remotion workspace before Studio or a render:
//  1. Brands/<client>/brand.yaml + logos  -> src/generated/brands.ts + public/brands/<client>/
//  2. src/projects/<client>/<reel>.tsx    -> src/generated/projects.ts (the list of compositions)
//  3. Raw/<client>/<reel>/ and Raw/<client>/_shared/ media -> public/reels/... (only for registered projects)
//  4. vo*.wav / vo*.mp3 without <name>.words.json -> word timings with faster-whisper (../.venv)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WS = path.resolve(HERE, "..");
export const ROOT = path.resolve(WS, "..");
const BRANDS = path.join(ROOT, "Brands");
const RAW = path.join(ROOT, "Raw");
const PUB = path.join(WS, "public");
const GEN = path.join(WS, "src", "generated");
const PROJECTS = path.join(WS, "src", "projects");
const MEDIA_EXT = new Set([".mp4", ".mov", ".m4v", ".webm", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg",
  ".mp3", ".wav", ".m4a", ".aac", ".ogg", ".json", ".ttf", ".otf", ".woff2"]);

const log = (m) => console.log(`[sync] ${m}`);
const write = (file, text) => {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === text) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** copy src -> dst only when size or mtime changed */
function copyIfChanged(src, dst) {
  const s = fs.statSync(src);
  if (fs.existsSync(dst)) {
    const d = fs.statSync(dst);
    if (d.size === s.size && Math.abs(d.mtimeMs - s.mtimeMs) < 2000) return false;
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  fs.utimesSync(dst, s.atime, s.mtime);
  return true;
}

/** mirror the media files of srcDir into dstDir (recursive), removing files that disappeared */
function mirror(srcDir, dstDir) {
  let copied = 0;
  const keep = new Set();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!e.name.startsWith(".")) walk(p); continue; }
      if (!MEDIA_EXT.has(path.extname(e.name).toLowerCase())) continue;
      const rel = path.relative(srcDir, p);
      keep.add(rel);
      if (copyIfChanged(p, path.join(dstDir, rel))) copied++;
    }
  };
  walk(srcDir);
  const prune = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { prune(p); if (!fs.readdirSync(p).length) fs.rmdirSync(p); continue; }
      if (!keep.has(path.relative(dstDir, p))) fs.unlinkSync(p);
    }
  };
  prune(dstDir);
  return copied;
}

// ---------------------------------------------------------------- brands
const darkest = (cols) => cols.filter(Boolean).sort((a, b) => lum(a) - lum(b))[0];
function lum(hex) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function syncBrands() {
  const out = {};
  if (!fs.existsSync(BRANDS)) return out;
  for (const id of fs.readdirSync(BRANDS)) {
    const dir = path.join(BRANDS, id);
    const yml = path.join(dir, "brand.yaml");
    if (!fs.statSync(dir).isDirectory() || !fs.existsSync(yml)) continue;
    const cfg = YAML.parse(fs.readFileSync(yml, "utf8")) || {};
    const rm = cfg.remotion || {};
    const colors = { primary: "#1E3A8A", secondary: "#0F172A", accent: "#FFD60A", ...(cfg.colors || {}) };
    const logos = {};
    for (const [key, names] of Object.entries({
      logo: ["logo.png", "logo.jpg", "logo.webp", "logo.svg"],
      logoLight: ["logo_white.png", "logo-reverse.png", "logo_light.png"],
      mark: ["logo_mark.png", "mark.png"],
    })) {
      const hit = names.find((n) => fs.existsSync(path.join(dir, n)));
      if (hit) {
        copyIfChanged(path.join(dir, hit), path.join(PUB, "brands", id, hit));
        logos[key] = `brands/${id}/${hit}`;
      }
    }
    out[id] = {
      id,
      name: cfg.name || id,
      tagline: cfg.tagline || "",
      cta: cfg.cta || "Call Now",
      phone: String(cfg.phone || ""),
      website: cfg.website || "",
      address: cfg.address || "",
      hashtags: cfg.hashtags || "",
      colors: {
        primary: colors.primary,
        secondary: colors.secondary,
        accent: colors.accent,
        dark: rm.dark || darkest([colors.primary, colors.secondary, colors.accent]),
        light: rm.light || "#FFFFFF",
      },
      font: rm.font || "Poppins",
      accentFont: rm.accent_font || "Instrument Serif",
      location: rm.location || "",
      areas: rm.areas || [],
      subline: rm.subline || "",
      logo: logos.logo || null,
      logoLight: logos.logoLight || null,
      mark: logos.mark || null,
    };
  }
  write(path.join(GEN, "brands.ts"),
    "// Generated by scripts/sync.mjs from ../Brands/*/brand.yaml - do not edit.\n" +
    `import type { Brand } from "../kit/brand";\nexport const BRANDS: Record<string, Brand> = ${JSON.stringify(out, null, 2)};\n`);
  return out;
}

// ---------------------------------------------------------------- projects
export function findProjects() {
  const list = [];
  if (!fs.existsSync(PROJECTS)) return list;
  for (const client of fs.readdirSync(PROJECTS).sort()) {
    const cdir = path.join(PROJECTS, client);
    if (!fs.statSync(cdir).isDirectory() || client.startsWith("_")) continue;
    for (const f of fs.readdirSync(cdir).sort()) {
      if (!/\.tsx?$/.test(f) || f.startsWith("_")) continue;
      list.push({ client, reel: f.replace(/\.tsx?$/, ""), file: `${client}/${f.replace(/\.tsx?$/, "")}` });
    }
  }
  return list;
}

function writeRegistry(list) {
  const lines = ["// Generated by scripts/sync.mjs from src/projects/<client>/<reel>.tsx - do not edit.",
    'import type { ReelDef } from "../kit/reel";'];
  list.forEach((p, i) => lines.push(`import p${i} from "../projects/${p.file}";`));
  lines.push("export const PROJECTS: { client: string; reel: string; def: ReelDef }[] = [");
  list.forEach((p, i) => lines.push(`  { client: ${JSON.stringify(p.client)}, reel: ${JSON.stringify(p.reel)}, def: p${i} },`));
  lines.push("];\n");
  write(path.join(GEN, "projects.ts"), lines.join("\n"));
}

// ---------------------------------------------------------------- media + voice-over timings
export function syncMedia(list, only, brands = {}) {
  const clients = new Set();
  const hintFor = (client) => {
    const b = brands[list.find((p) => p.client === client)?.brand ?? client] || brands[client];
    if (!b) return "";
    return [b.name, b.location, ...(b.areas || []), b.subline].filter(Boolean).join(", ");
  };
  let copied = 0;
  for (const p of list) {
    if (only && !(p.client === only.client && p.reel === only.reel)) continue;
    const src = path.join(RAW, p.client, p.reel);
    if (fs.existsSync(src)) { transcribeVoice(src, hintFor(p.client)); copied += mirror(src, path.join(PUB, "reels", p.client, p.reel)); }
    clients.add(p.client);
  }
  for (const c of clients) {
    const shared = path.join(RAW, c, "_shared");
    if (fs.existsSync(shared)) { transcribeVoice(shared, hintFor(c)); copied += mirror(shared, path.join(PUB, "reels", c, "_shared")); }
  }
  if (copied) log(`copied ${copied} media file(s) into public/reels`);
  if (only) {
    // Remotion copies the whole public/ folder on every render: keep just this reel's media there.
    const reels = path.join(PUB, "reels");
    for (const c of fs.existsSync(reels) ? fs.readdirSync(reels) : []) {
      for (const r of fs.readdirSync(path.join(reels, c))) {
        if (c === only.client && (r === only.reel || r === "_shared")) continue;
        fs.rmSync(path.join(reels, c, r), { recursive: true, force: true });
      }
      if (!fs.readdirSync(path.join(reels, c)).length) fs.rmdirSync(path.join(reels, c));
    }
  }
}

function transcribeVoice(dir, hint = "") {
  const py = path.join(ROOT, ".venv", "Scripts", "python.exe");
  for (const f of fs.readdirSync(dir)) {
    if (!/^vo.*\.(wav|mp3|m4a)$/i.test(f)) continue;
    const audio = path.join(dir, f);
    const json = audio.replace(/\.[^.]+$/, ".words.json");
    if (fs.existsSync(json) && fs.statSync(json).mtimeMs >= fs.statSync(audio).mtimeMs) continue;
    if (!fs.existsSync(py)) { log(`skip word timings for ${f}: run ../setup.ps1 first`); continue; }
    log(`word timings for ${path.relative(ROOT, audio)} ...`);
    const r = spawnSync(py, [path.join(HERE, "words.py"), audio, json, "", hint], { stdio: "inherit" });
    if (r.status !== 0) log(`  failed - captions for ${f} will fall back to the script text`);
  }
}

export function syncAll(only) {
  const brands = syncBrands();
  const list = findProjects();
  writeRegistry(list);
  syncMedia(list, only, brands);
  return { brands, list };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { brands, list } = syncAll();
  log(`${Object.keys(brands).length} brand(s), ${list.length} reel project(s)`);
}
