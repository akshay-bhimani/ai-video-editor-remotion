#!/usr/bin/env python
"""
AI Reel Maker - raw clips -> branded, captioned 9:16 reels (1080x1920, 30 fps, -14 LUFS).

Folders (next to this file):
  Brands/<client>/      logo.png (+ brand.yaml, auto-created from the logo), optional fonts/ and music/
  Raw/<client>/         the clips for one reel ... or Raw/<client>/<reel-name>/ for several reels
                        optional job.yaml in the reel folder (hook, points, cta, duration, ...)
  Reference/<client>/   (or Reference/<client>/<reel-name>/) reference reels -> pacing and length
  Music/                shared royalty-free tracks (used when a brand has none)
  Export/<client>/      finished reel (.mp4) + thumbnail (.jpg) + ready-to-paste post caption (.txt)

Usage:
  python reel.py                     every client / reel in Raw that is new or changed
  python reel.py <client>            one client
  python reel.py <client> <reel>     one reel
  options: --force (remake even if unchanged)  --gpu (fast NVIDIA encode)  --keep (keep work files)
           --model small|base|medium (speech model)  --list
"""
from __future__ import annotations

import argparse
import colorsys
import datetime as dt
import hashlib
import json
import math
import os
import random
import re
import shutil
import statistics
import subprocess
import sys
import time
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
import warnings
warnings.filterwarnings("ignore", category=UserWarning)

import numpy as np
import yaml
from PIL import Image, ImageDraw, ImageFilter, ImageFont

VERSION = "1.0"
ROOT = Path(__file__).resolve().parent
RAW, REF, EXPORT, BRANDS, MUSIC, WORK = (ROOT / n for n in ("Raw", "Reference", "Export", "Brands", "Music", ".work"))
W, H, FPS = 1080, 1920, 30
END_DUR, XFADE = 2.8, 0.4
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".avi", ".webm", ".3gp", ".mts", ".m2ts", ".wmv"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
AUDIO_EXT = {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"}
FILLERS = {"um", "umm", "uh", "uhh", "uhm", "erm", "hmm", "hm", "ah", "eh"}
WIN_FONTS = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
FONT_FILES = {"segoe ui black": "seguibl.ttf", "segoe ui": "segoeuib.ttf", "arial black": "ariblk.ttf",
              "arial": "arialbd.ttf", "impact": "impact.ttf", "bahnschrift": "bahnschrift.ttf",
              "verdana": "verdanab.ttf", "tahoma": "tahomabd.ttf"}
GRADES = {
    "natural": "eq=contrast=1.04:saturation=1.10,unsharp=5:5:0.45:5:5:0",
    "punchy": "eq=contrast=1.10:saturation=1.25:gamma=0.97,unsharp=5:5:0.6:5:5:0,vignette=angle=PI/5",
    "warm": "eq=contrast=1.05:saturation=1.12,colorbalance=rs=0.04:gs=0.01:bs=-0.04:rm=0.03:bm=-0.03,unsharp=5:5:0.45:5:5:0",
    "cool": "eq=contrast=1.05:saturation=1.08,colorbalance=rs=-0.03:bs=0.04:bm=0.03,unsharp=5:5:0.45:5:5:0",
    "off": "",
}
JOB_DEFAULTS = {
    "hook": "",              # big title for the first ~3 s ("3 signs you need a root canal")
    "points": [],            # on-screen text beats for b-roll / promo reels
    "cta": None,             # overrides brand cta on the end card
    "duration": None,        # target length in seconds (b-roll reels); default: reference length or 15
    "mode": "auto",          # auto | talking | broll
    "music": "auto",         # auto | none | <file name>
    "music_volume": 0.22,
    "style": "auto",         # auto | crop | blur   (how non-vertical footage is fitted)
    "captions": True,
    "caption_case": "upper", # upper | normal
    "language": None,        # en, hi, gu ... (default: brand language or auto-detect)
    "grade": None,           # natural | punchy | warm | cool | off (default: brand grade)
    "shot_length": None,     # seconds per b-roll shot (default: from reference, or 1.6)
    "cutaways": True,        # talking reels: drop b-roll clips over the speech
    "zoom_cuts": True,       # talking reels: punch-in on every other jump cut
    "broll_audio": None,     # 0..1 volume of b-roll's own sound (default 0 with music, 1 without)
    "end_card": True,
    "max_gap": 0.45,         # talking reels: pauses longer than this get cut
}
BRAND_TEMPLATE = """# Brand settings for {name}. Colours were read from the logo - edit anything.
name: "{name}"
tagline: ""                # short line on the end card
cta: "Call Now"            # button text on the end card (Book Now, Visit Today, DM Us ...)
phone: ""
website: ""
address: ""
hashtags: ""               # e.g. "#dentist #ahmedabad #smile"
colors:
  primary: "{primary}"
  secondary: "{secondary}"
  accent: "{accent}"       # caption highlight colour
font: "Segoe UI Black"     # installed font name, or drop .ttf files into Brands/{folder}/fonts and use their name
language: ""               # "" = auto-detect, or en / hi / gu / mr ...
grade: natural             # natural | punchy | warm | cool | off
logo_position: top-right   # top-right | top-left | none
"""


# ----------------------------------------------------------------------------- helpers
def log(msg: str) -> None:
    print(f"   {msg}", flush=True)


def find_tool(name: str) -> str:
    p = shutil.which(name)
    if p:
        return p
    link = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Links" / f"{name}.exe"
    if link.exists():
        return str(link)
    sys.exit(f"{name} not found. Install it with:  winget install Gyan.FFmpeg")


FFMPEG, FFPROBE = find_tool("ffmpeg"), find_tool("ffprobe")


def run(cmd, cwd=None) -> subprocess.CompletedProcess:
    r = subprocess.run([str(c) for c in cmd], cwd=cwd, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    if r.returncode != 0:
        tail = "\n".join(r.stderr.strip().splitlines()[-20:])
        raise RuntimeError(f"ffmpeg step failed:\n{tail}")
    return r


def even(x: float) -> int:
    return int(round(x / 2)) * 2


def frames(d: float) -> int:
    return max(1, int(round(d * FPS)))


def probe(path: Path) -> dict:
    if path.suffix.lower() in IMAGE_EXT:
        with Image.open(path) as im:
            w, h = im.size
        return {"duration": None, "w": w, "h": h, "audio": False, "image": True}
    d = json.loads(run([FFPROBE, "-v", "error", "-print_format", "json", "-show_streams", "-show_format", path]).stdout)
    v = next((s for s in d["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in d["streams"] if s["codec_type"] == "audio"), None)
    dur = float(d.get("format", {}).get("duration") or (v or {}).get("duration") or 0)
    w, h = (int(v["width"]), int(v["height"])) if v else (0, 0)
    rot = 0
    if v:
        rot = int(float((v.get("tags") or {}).get("rotate", 0) or 0))
        for sd in v.get("side_data_list") or []:
            if "rotation" in sd:
                rot = int(float(sd["rotation"]))
    if abs(rot) % 180 == 90:
        w, h = h, w
    return {"duration": dur, "w": w, "h": h, "audio": a is not None, "image": False, "has_video": v is not None}


def media_in(d: Path) -> list[Path]:
    # folders made by other builders: Remotion reels (.remotion marker) and custom build.py reels
    if (d / ".remotion").exists() or (d / "build.py").exists():
        return []
    return sorted(p for p in d.iterdir() if p.is_file() and p.suffix.lower() in VIDEO_EXT | IMAGE_EXT
                  and not p.name.startswith(("_", ".")))


# ----------------------------------------------------------------------------- colours
def hex_to_rgb(h: str) -> tuple:
    h = h.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def rgb_to_hex(c) -> str:
    return "#%02X%02X%02X" % tuple(int(max(0, min(255, x))) for x in c[:3])


def lum(hexc: str) -> float:
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = hex_to_rgb(hexc)
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def text_on(hexc: str) -> str:
    L = lum(hexc)
    return "#FFFFFF" if (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) else "#111111"


def shade(hexc: str, f: float) -> str:
    return rgb_to_hex([x * f for x in hex_to_rgb(hexc)])


def cdist(a: str, b: str) -> float:
    return math.dist(hex_to_rgb(a), hex_to_rgb(b))


def ass_color(hexc: str, alpha: int = 0) -> str:
    r, g, b = hex_to_rgb(hexc)
    return f"&H{alpha:02X}{b:02X}{g:02X}{r:02X}"


def extract_palette(logo: Path, n: int = 8) -> list[dict]:
    img = Image.open(logo).convert("RGBA")
    img.thumbnail((220, 220))
    a = np.asarray(img).reshape(-1, 4)
    px = a[a[:, 3] > 160][:, :3]
    if not len(px):
        return []
    strip = Image.fromarray(px.reshape(1, -1, 3).astype(np.uint8), "RGB")
    q = strip.quantize(colors=n, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()
    out = []
    for cnt, idx in sorted(q.getcolors(), reverse=True):
        c = tuple(pal[idx * 3: idx * 3 + 3])
        _, s, v = colorsys.rgb_to_hsv(*[x / 255 for x in c])
        out.append({"hex": rgb_to_hex(c), "share": cnt / len(px), "s": s, "v": v})
    return out


def pick_brand_colors(palette: list[dict]) -> dict:
    colorful = [c for c in palette if c["s"] > 0.25 and c["v"] > 0.18 and c["share"] > 0.01]
    darks = [c for c in palette if c["v"] < 0.3]
    if colorful:
        primary = colorful[0]["hex"]
    elif darks:
        primary = darks[0]["hex"]
    else:
        primary = "#1E3A8A"
    secondary = next((c["hex"] for c in colorful[1:] if cdist(c["hex"], primary) > 90), None) or shade(primary, 0.55)
    vivid = sorted(colorful, key=lambda c: c["s"] * c["v"], reverse=True)
    accent = next((c["hex"] for c in vivid if cdist(c["hex"], primary) > 90 and lum(c["hex"]) > 0.2), None)
    if not accent:
        accent = "#FFD60A" if cdist(primary, "#FFD60A") > 120 else "#FFFFFF"
    return {"primary": primary, "secondary": secondary, "accent": accent}


# ----------------------------------------------------------------------------- brand / job config
def find_logo(bdir: Path) -> Path | None:
    imgs = sorted(p for p in bdir.glob("*") if p.suffix.lower() in IMAGE_EXT)
    return next((p for p in imgs if p.stem.lower().startswith("logo")), imgs[0] if imgs else None)


def load_brand(client: str) -> dict:
    bdir = BRANDS / client
    bdir.mkdir(parents=True, exist_ok=True)
    logo = find_logo(bdir)
    cfg_path = bdir / "brand.yaml"
    auto = pick_brand_colors(extract_palette(logo)) if logo else {"primary": "#1E3A8A", "secondary": "#0F172A", "accent": "#FFD60A"}
    if not cfg_path.exists():
        cfg_path.write_text(BRAND_TEMPLATE.format(name=client.replace("-", " ").title(), folder=client, **auto), "utf-8")
        log(f"created {cfg_path.relative_to(ROOT)} (colours from {'logo' if logo else 'defaults'}) - fill in phone/website")
    cfg = yaml.safe_load(cfg_path.read_text("utf-8")) or {}
    colors = {**auto, **{k: v for k, v in (cfg.get("colors") or {}).items() if v}}
    brand = {
        "name": cfg.get("name") or client, "tagline": cfg.get("tagline") or "", "cta": cfg.get("cta") or "Call Now",
        "phone": str(cfg.get("phone") or ""), "website": cfg.get("website") or "", "address": cfg.get("address") or "",
        "hashtags": cfg.get("hashtags") or "", "colors": colors, "font": cfg.get("font") or "Segoe UI Black",
        "language": cfg.get("language") or None, "grade": cfg.get("grade") or "natural",
        "logo_position": cfg.get("logo_position") or "top-right",
        "logo": logo, "dir": bdir, "cfg_path": cfg_path,
    }
    # caption highlight must stay readable on video: use the brightest vivid brand colour, else yellow
    hl = colors["accent"]
    if lum(hl) < 0.18:
        hl = next((c for c in (colors["secondary"], colors["primary"]) if lum(c) >= 0.18), "#FFD60A")
    brand["highlight"] = hl
    return brand


def load_job(job_dir: Path) -> dict:
    job = dict(JOB_DEFAULTS)
    for name in ("job.yaml", "job.yml"):
        p = job_dir / name
        if p.exists():
            job.update({k: v for k, v in (yaml.safe_load(p.read_text("utf-8")) or {}).items() if v is not None})
    job["points"] = [str(x) for x in (job.get("points") or [])]
    return job


def font_file(brand: dict) -> Path | None:
    fam = brand["font"].lower().strip()
    fdir = brand["dir"] / "fonts"
    if fdir.exists():
        files = sorted([*fdir.glob("*.ttf"), *fdir.glob("*.otf")])
        key = re.sub(r"[\s_-]", "", fam)
        hit = [f for f in files if key in re.sub(r"[\s_-]", "", f.stem.lower())]
        bold = [f for f in hit if re.search(r"black|extrabold|heavy|bold", f.stem, re.I)]
        if bold or hit or files:
            return (bold or hit or files)[0]
    if fam in FONT_FILES and (WIN_FONTS / FONT_FILES[fam]).exists():
        return WIN_FONTS / FONT_FILES[fam]
    for cand in ("seguibl.ttf", "ariblk.ttf", "arialbd.ttf"):
        if (WIN_FONTS / cand).exists():
            return WIN_FONTS / cand
    return None


def resolve_music(job: dict, job_dir: Path, brand: dict) -> Path | None:
    choice = str(job.get("music") or "auto").strip()
    if choice.lower() in ("none", "off", "false", "no"):
        return None
    pools = [job_dir, brand["dir"] / "music", MUSIC]
    tracks = lambda d: sorted(p for p in d.glob("*") if p.suffix.lower() in AUDIO_EXT) if d.exists() else []
    if choice.lower() != "auto":
        for d in pools:
            if (d / choice).exists():
                return d / choice
        log(f"music '{choice}' not found - using auto")
    for d in pools:
        t = tracks(d)
        if t:
            return t[0] if d == job_dir else random.choice(t)
    return None


# ----------------------------------------------------------------------------- analysis
def scene_cuts(path: Path, thr: float = 0.3, limit: float = 240) -> list[float]:
    r = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-t", str(limit), "-i", str(path), "-an", "-vf",
                        f"scale=320:-2,select='gt(scene,{thr})',showinfo", "-f", "null", "-"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    return [float(x) for x in re.findall(r"pts_time:([\d.]+)", r.stderr)]


def analyze_refs(refs: list[Path], work: Path) -> dict | None:
    durs, shots = [], []
    for i, r in enumerate(refs):
        info = probe(r)
        if not info.get("has_video", True) or not info["duration"]:
            continue
        cuts = scene_cuts(r)
        durs.append(info["duration"])
        shots.append(info["duration"] / (len(cuts) + 1))
        try:  # contact sheet, handy for reviewing the reference style
            n = 12
            run([FFMPEG, "-y", "-v", "error", "-i", r, "-vf",
                 f"fps={n / max(info['duration'], 1):.4f},scale=270:-2,tile=6x2", "-frames:v", "1", work / f"ref_{i}.jpg"])
        except RuntimeError:
            pass
    if not durs:
        return None
    return {"duration": statistics.median(durs), "shot": statistics.median(shots), "count": len(durs)}


_model = None


def transcribe(path: Path, size: str, language: str | None) -> dict:
    cache = WORK / "_transcripts"
    cache.mkdir(parents=True, exist_ok=True)
    st = path.stat()
    key = hashlib.md5(f"{path}|{st.st_size}|{st.st_mtime}|{size}|{language}".encode()).hexdigest()[:16]
    cf = cache / f"{key}.json"
    if cf.exists():
        return json.loads(cf.read_text("utf-8"))
    global _model
    if _model is None:
        from faster_whisper import WhisperModel
        log(f"loading speech model '{size}' (downloads once, then cached)...")
        _model = WhisperModel(size, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
    log(f"transcribing {path.name} ...")
    pcm = subprocess.run([FFMPEG, "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000",
                          "-f", "f32le", "-"], capture_output=True).stdout
    audio = np.frombuffer(pcm, np.float32).copy()
    if len(audio) < 1600:
        return {"lang": None, "words": []}
    segs, info = _model.transcribe(audio, language=language or None, word_timestamps=True,
                                   vad_filter=True, beam_size=5)
    words = []
    for s in segs:
        for w in s.words or []:
            t = w.word.strip()
            if t:
                words.append({"w": t, "s": round(w.start, 3), "e": round(w.end, 3), "p": round(w.probability, 3)})
    out = {"lang": info.language, "words": words}
    cf.write_text(json.dumps(out, ensure_ascii=False), "utf-8")
    return out


def norm_word(t: str) -> str:
    return re.sub(r"[^\w']", "", t.lower())


def speech_segments(words: list[dict], clip_dur: float, gap: float) -> list[list]:
    ws = [w for w in words if norm_word(w["w"]) not in FILLERS]
    groups, cur = [], []
    for w in ws:
        if cur and w["s"] - cur[-1]["e"] > gap:
            groups.append(cur)
            cur = []
        cur.append(w)
    if cur:
        groups.append(cur)
    segs = []
    for g in groups:
        s, e = max(0.0, g[0]["s"] - 0.08), min(clip_dur, g[-1]["e"] + 0.18)
        if segs and s <= segs[-1][1]:
            segs[-1][1] = e
            segs[-1][2] += g
        elif e - s > 0.2:
            segs.append([s, e, list(g)])
    return segs


def frame_score(path: Path, t: float) -> float:
    r = subprocess.run([FFMPEG, "-v", "error", "-ss", f"{t:.3f}", "-i", str(path), "-frames:v", "1",
                        "-vf", "scale=256:256,format=gray", "-f", "rawvideo", "-"], capture_output=True)
    if len(r.stdout) < 65536:
        return 0.0
    a = np.frombuffer(r.stdout[:65536], np.uint8).reshape(256, 256).astype(np.float32)
    lap = 4 * a[1:-1, 1:-1] - a[:-2, 1:-1] - a[2:, 1:-1] - a[1:-1, :-2] - a[1:-1, 2:]
    m = a.mean()
    return math.log1p(float(lap.var())) - (2.0 if m < 40 or m > 220 else 0.0)


def broll_candidates(clips: list, shot: float) -> list[dict]:
    cands = []
    for ci, (p, info) in enumerate(clips):
        if info["image"]:
            cands.append({"clip": ci, "start": 0.0, "max": 99.0, "score": 6.0})
            continue
        d = info["duration"] or 0
        if d < 0.5:
            continue
        cuts = [0.0] + [c for c in scene_cuts(p) if 0.25 < c < d - 0.25] + [d]
        for a, b in zip(cuts, cuts[1:]):
            a2, b2 = a + 0.15, b - 0.1
            L = b2 - a2
            if L < min(0.6, shot):
                continue
            k = max(1, min(6, int(L // (shot * 1.15))))
            for j in range(k):
                ln = min(shot, L / k)
                st = max(a2, min(a2 + L * (j + 0.5) / k - ln / 2, b2 - ln))
                cands.append({"clip": ci, "start": st, "max": b2 - st,
                              "score": frame_score(p, st + ln / 2)})
    return cands


def select_shots(cands: list[dict], n: int, nclips: int) -> list[dict]:
    if len(cands) <= n:
        return sorted(cands, key=lambda c: (c["clip"], c["start"]))
    chosen = []
    for ci in range(nclips):  # every clip gets at least its best moment
        mine = [c for c in cands if c["clip"] == ci]
        if mine and len(chosen) < n:
            chosen.append(max(mine, key=lambda c: c["score"]))
    for c in sorted(cands, key=lambda c: c["score"], reverse=True):
        if len(chosen) >= n:
            break
        if c not in chosen:
            chosen.append(c)
    return sorted(chosen, key=lambda c: (c["clip"], c["start"]))


def detect_beat(music: Path) -> dict | None:
    r = subprocess.run([FFMPEG, "-v", "error", "-t", "60", "-i", str(music), "-ac", "1", "-ar", "11025",
                        "-f", "f32le", "-"], capture_output=True)
    x = np.frombuffer(r.stdout, np.float32)
    if len(x) < 11025 * 5:
        return None
    hop = 128
    n = len(x) // hop
    env = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1))
    flux = np.maximum(0, np.diff(np.log1p(env * 100)))
    flux = flux - flux.mean()
    rate = 11025 / hop
    ac = np.correlate(flux, flux, "full")[len(flux) - 1:]
    lo, hi = int(60 * rate / 180), int(60 * rate / 70)
    lag = lo + int(np.argmax(ac[lo: hi + 1]))
    y0, y1, y2 = ac[lag - 1], ac[lag], ac[lag + 1]  # parabolic refinement -> sub-frame tempo
    den = y0 - 2 * y1 + y2
    lagf = lag + (0.5 * (y0 - y2) / den if den else 0.0)
    offset = int(np.argmax([flux[p::lag].sum() for p in range(lag)])) / rate
    return {"bpm": 60 * rate / lagf, "period": lagf / rate, "offset": offset}


# ----------------------------------------------------------------------------- rendering pieces
def fit_chain(style: str, tw: int, th: int, zoom: float = 1.0) -> str:
    if style == "blur":
        return (f"split[a][b];[a]scale={tw}:{th}:force_original_aspect_ratio=increase,crop={tw}:{th},"
                f"boxblur=40:3,eq=brightness=-0.07:saturation=0.9[bg];"
                f"[b]scale={tw}:{th}:force_original_aspect_ratio=decrease:force_divisible_by=2[fg];"
                f"[bg][fg]overlay=(W-w)/2:(H-h)/2")
    return (f"scale={even(tw * zoom)}:{even(th * zoom)}:force_original_aspect_ratio=increase:force_divisible_by=2,"
            f"crop={tw}:{th}")


def pick_style(job_style: str, info: dict, kind: str) -> str:
    if job_style in ("crop", "blur"):
        return job_style
    ar = info["w"] / max(info["h"], 1)
    return "crop" if ar <= 0.8 or kind == "talking" else "blur"


def render_segment(src: Path, out: Path, start: float, dur: float, info: dict, *, style: str, grade: str,
                   zoom: float = 1.0, audio_vol: float = 1.0, video_only: bool = False) -> float:
    nf = frames(dur)
    dur = nf / FPS
    cmd = [FFMPEG, "-y", "-v", "error"]
    if info["image"]:
        cmd += ["-loop", "1", "-framerate", FPS, "-t", f"{dur:.3f}", "-i", src]
        chain = (fit_chain(style, W * 2, H * 2) +
                 f",zoompan=z='1+0.09*on/{nf}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS}")
    else:
        cmd += ["-ss", f"{start:.3f}", "-t", f"{dur + 0.05:.3f}", "-i", src]
        chain = fit_chain(style, W, H, zoom)
    vf = f"[0:v]{chain}" + (f",{grade}" if grade else "") + f",fps={FPS},format=yuv420p,setsar=1,tpad=stop_mode=clone:stop_duration=1,trim=end_frame={nf}[v]"
    if video_only:
        fc, maps = vf, ["-map", "[v]", "-an"]
    elif info["audio"] and audio_vol > 0:
        fc = vf + (f";[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume={audio_vol},"
                   f"afade=t=in:d=0.02,apad,atrim=0:{dur:.3f},afade=t=out:st={max(0, dur - 0.04):.3f}:d=0.04[a]")
        maps = ["-map", "[v]", "-map", "[a]"]
    else:
        cmd += ["-f", "lavfi", "-t", f"{dur:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
        fc, maps = vf, ["-map", "[v]", "-map", "1:a"]
    cmd += ["-filter_complex", fc, *maps, "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
            "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le", "-ar", "48000", "-t", f"{dur:.3f}", out]
    run(cmd)
    return dur


def concat(parts: list[Path], out: Path) -> None:
    lst = out.with_suffix(".txt")
    lst.write_text("".join(f"file '{p.name}'\n" for p in parts), "utf-8")
    run([FFMPEG, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst.name, "-c", "copy", out.name], cwd=out.parent)


# ---- subtitles (ASS)
def ass_time(t: float) -> str:
    t = max(0.0, t)
    cs = int(round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


def ass_text(t: str) -> str:
    return t.replace("\\", "/").replace("{", "(").replace("}", ")").replace("\n", "\\N")


def clean_caption(t: str, upper: bool) -> str:
    t = re.sub(r"^[\"'“”‘’(\[]+|[\"'“”‘’)\],.;:!?…]+$", "", t.strip())
    return t.upper() if upper else t


def build_ass(path: Path, brand: dict, job: dict, words: list[dict], body_dur: float, mode: str) -> None:
    c = brand["colors"]
    font = brand["font"]
    prim, sec = c["primary"], c["secondary"]
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,{font},80,&H00FFFFFF,&H00FFFFFF,&H00000000,&H78000000,-1,0,0,0,100,100,0,0,1,7,3,2,90,130,{int(H * 0.27)},1
Style: Hook,{font},94,{ass_color(text_on(prim))},&H00FFFFFF,{ass_color(prim)},{ass_color(prim)},-1,0,0,0,100,100,0,0,3,24,0,8,100,100,{int(H * 0.17)},1
Style: Point,{font},80,{ass_color(text_on(sec))},&H00FFFFFF,{ass_color(sec)},{ass_color(sec)},-1,0,0,0,100,100,0,0,3,22,0,5,110,130,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    ev = []
    hook = (job.get("hook") or "").strip()
    if hook:
        ev.append(f"Dialogue: 2,{ass_time(0.05)},{ass_time(min(3.2, body_dur))},Hook,,0,0,0,,"
                  r"{\fad(120,220)\fscx70\fscy70\t(0,220,\fscx100\fscy100)}" + ass_text(hook))
    if mode == "broll" and job["points"]:
        t0 = 3.3 if hook else 0.4
        span = (body_dur - 0.2 - t0) / len(job["points"])
        for i, ptxt in enumerate(job["points"]):
            s = t0 + i * span
            ev.append(f"Dialogue: 1,{ass_time(s + 0.05)},{ass_time(s + span - 0.1)},Point,,0,0,0,,"
                      r"{\fad(150,150)\fscx80\fscy80\t(0,200,\fscx100\fscy100)}" + ass_text(ptxt))
    if mode == "talking" and job.get("captions", True) and words:
        upper = str(job.get("caption_case", "upper")).lower() == "upper"
        hl = ass_color(brand["highlight"])
        chunks, cur = [], []
        for w in words:
            t = clean_caption(w["w"], upper)
            if not t:
                continue
            w = {**w, "t": t}
            if cur and (len(cur) >= 3 or sum(len(x["t"]) + 1 for x in cur) + len(t) > 16
                        or w["s"] - cur[-1]["e"] > 0.6 or cur[-1]["w"].rstrip().endswith((".", "?", "!", ",", "।"))):
                chunks.append(cur)
                cur = []
            cur.append(w)
        if cur:
            chunks.append(cur)
        for k, ch in enumerate(chunks):
            nxt = chunks[k + 1][0]["s"] if k + 1 < len(chunks) else body_dur
            end = min(nxt, ch[-1]["e"] + 0.35, body_dur)
            if hook and ch[0]["s"] < 3.2:  # keep captions clear of the hook box timing (different area anyway)
                pass
            for i, w in enumerate(ch):
                st = w["s"] if i else ch[0]["s"]
                en = ch[i + 1]["s"] if i + 1 < len(ch) else end
                if en - st < 0.04:
                    continue
                pop = r"{\fscx88\fscy88\t(0,90,\fscx100\fscy100)}" if i == 0 else ""
                txt = " ".join(
                    ("{\\c" + hl + "\\t(0,80,\\fscx112\\fscy112)\\t(80,170,\\fscx100\\fscy100)}" + ass_text(x["t"]) + "{\\r}")
                    if j == i else ass_text(x["t"]) for j, x in enumerate(ch))
                ev.append(f"Dialogue: 0,{ass_time(st)},{ass_time(en)},Cap,,0,0,0,,{pop}{txt}")
    path.write_text(head + "\n".join(ev) + "\n", "utf-8")


# ---- logo + end card (Pillow)
def prep_logo(path: Path, maxw: int, maxh: int, force_card: bool | None = None) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    box = im.getchannel("A").point(lambda a: 255 if a > 10 else 0).getbbox()
    if box:
        im = im.crop(box)
    transparent = im.getchannel("A").getextrema()[0] < 250
    im.thumbnail((maxw, maxh), Image.LANCZOS)
    need_card = (not transparent) if force_card is None else force_card
    if transparent and force_card is None:  # dark logo on transparent bg would vanish on dark video
        a = np.asarray(im).reshape(-1, 4).astype(np.float32)
        px = a[a[:, 3] > 128]
        if len(px) and float((px[:, :3] @ np.array([0.2126, 0.7152, 0.0722])).mean()) < 70:
            need_card = True
    if need_card:
        pad = int(min(im.size) * 0.16) + 10
        card = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0))
        ImageDraw.Draw(card).rounded_rectangle((0, 0, card.width - 1, card.height - 1), radius=pad + 8,
                                               fill=(255, 255, 255, 240))
        card.alpha_composite(im, (pad, pad))
        im = card
    else:  # soft shadow for contrast
        sh = Image.new("RGBA", (im.width + 40, im.height + 40), (0, 0, 0, 0))
        a = im.getchannel("A").point(lambda v: int(v * 0.55))
        sh.paste((0, 0, 0, 255), (20, 22), a)
        sh = sh.filter(ImageFilter.GaussianBlur(8))
        sh.alpha_composite(im, (20, 20))
        im = sh
    return im


def wrap_px(draw, text: str, font, maxw: int) -> list[str]:
    lines, cur = [], ""
    for word in text.split():
        trial = (cur + " " + word).strip()
        if draw.textlength(trial, font=font) <= maxw or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def make_endcard(brand: dict, cta: str, out: Path) -> None:
    c = brand["colors"]
    prim, dark = np.array(hex_to_rgb(c["primary"]), float), np.array(hex_to_rgb(shade(c["primary"], 0.4)), float)
    g = np.linspace(0, 1, H)[:, None, None]
    arr = np.repeat(prim * (1 - g) + dark * g, W, axis=1).astype(np.uint8)
    img = Image.fromarray(arr).convert("RGBA")
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-350, -250, 750, 850), fill=hex_to_rgb(c["secondary"]) + (90,))
    gd.ellipse((450, 1250, 1550, 2350), fill=hex_to_rgb(c["accent"]) + (70,))
    img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(140)))
    d = ImageDraw.Draw(img)
    fpath = font_file(brand)
    F = lambda s: ImageFont.truetype(str(fpath), s) if fpath else ImageFont.load_default(s)
    fg = text_on(c["primary"])
    blocks = []  # (kind, payload, height)
    if brand["logo"]:
        lg = prep_logo(brand["logo"], 620, 400)
        blocks.append(("img", lg, lg.height))
    if brand["tagline"]:
        f = F(54)
        lines = wrap_px(d, brand["tagline"], f, 900)
        blocks.append(("text", (lines, f, fg, 70), 70 * len(lines)))
    if cta:
        f = F(82)
        blocks.append(("pill", (cta.upper(), f), 150))
    info = [x for x in (brand["phone"], brand["website"]) if x]
    f_info = F(52)
    for x in info:
        blocks.append(("text", ([x], f_info, fg, 68), 68))
    if brand["address"]:
        f_addr = F(40)
        lines = wrap_px(d, brand["address"], f_addr, 860)[:3]
        blocks.append(("text", (lines, f_addr, fg, 54), 54 * len(lines)))
    gapy = 56
    total = sum(b[2] for b in blocks) + gapy * (len(blocks) - 1)
    top, bottom = int(H * 0.12), int(H * 0.74)  # keeps clear of the Reels UI at the bottom
    y = top + max(0, (bottom - top - total) // 2)
    for kind, pay, hgt in blocks:
        if kind == "img":
            img.alpha_composite(pay, ((W - pay.width) // 2, y))
        elif kind == "text":
            lines, f, col, lh = pay
            for i, ln in enumerate(lines):
                d.text((W // 2, y + i * lh + lh // 2), ln, font=f, fill=col, anchor="mm")
        elif kind == "pill":
            txt, f = pay
            tw = d.textlength(txt, font=f)
            pw = int(tw + 140)
            x0 = (W - pw) // 2
            acc = c["accent"] if cdist(c["accent"], c["primary"]) > 80 else "#FFFFFF"
            d.rounded_rectangle((x0 + 6, y + 10, x0 + pw + 6, y + hgt + 10), radius=hgt // 2, fill=(0, 0, 0, 90))
            d.rounded_rectangle((x0, y, x0 + pw, y + hgt), radius=hgt // 2, fill=hex_to_rgb(acc) + (255,))
            d.text((W // 2, y + hgt // 2 + 2), txt, font=f, fill=text_on(acc), anchor="mm")
        y += hgt + gapy
    img.convert("RGB").save(out, quality=95)


# ----------------------------------------------------------------------------- final render
def final_render(work: Path, body_dur: float, has_hook_logo: tuple, cutaways: list, end_png: Path | None,
                 music: Path | None, beat: dict | None, speech_vol: float, music_vol: float,
                 out: Path, gpu: bool) -> float:
    inputs, fc = [["-i", "body.mkv"]], []
    idx, v = 1, "[0:v]"
    for i, (f, st, ln) in enumerate(cutaways):
        inputs.append(["-i", f.name])
        fc.append(f"[{idx}:v]setpts=PTS-STARTPTS+{st:.3f}/TB[c{i}]")
        fc.append(f"{v}[c{i}]overlay=0:0:eof_action=pass:enable='between(t,{st:.3f},{st + ln:.3f})'[o{i}]")
        v, idx = f"[o{i}]", idx + 1
    logo, lx, ly = has_hook_logo
    if logo:
        inputs.append(["-loop", "1", "-framerate", str(FPS), "-i", logo.name])
        fc.append(f"{v}[{idx}:v]overlay={lx}:{ly}:shortest=1[lg]")
        v, idx = "[lg]", idx + 1
    fc.append(f"{v}ass=subs.ass:fontsdir=fonts,fps={FPS},format=yuv420p,setsar=1,settb=AVTB[vb]")
    if end_png:
        inputs.append(["-loop", "1", "-framerate", str(FPS), "-t", f"{END_DUR}", "-i", end_png.name])
        # freeze the last frame, then fade the end card in over it (more reliable than xfade)
        off = body_dur - XFADE
        fc.append(f"[vb]tpad=stop_mode=clone:stop_duration={END_DUR:.3f}[vbp]")
        fc.append(f"[{idx}:v]fps={FPS},format=yuva420p,setsar=1,fade=t=in:st=0:d={XFADE}:alpha=1,"
                  f"setpts=PTS-STARTPTS+{off:.3f}/TB[ve]")
        fc.append(f"[vbp][ve]overlay=0:0:eof_action=repeat,format=yuv420p[vout]")
        idx += 1
        total = body_dur + END_DUR - XFADE
    else:
        fc.append("[vb]null[vout]")
        total = body_dur
    if music:
        off = beat["offset"] if beat else 0.0
        inputs.append(["-stream_loop", "-1", "-i", music.name])
        fc.append(f"[0:a]volume={speech_vol},apad,atrim=0:{total:.3f},asplit=2[sp][sc]")
        fc.append(f"[{idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
                  f"atrim=start={off:.3f}:duration={total:.3f},asetpts=PTS-STARTPTS,volume={music_vol},"
                  f"afade=t=in:d=0.4,afade=t=out:st={max(0, total - 1.4):.3f}:d=1.4[mu]")
        fc.append("[mu][sc]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=400[md]")
        fc.append("[sp][md]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]")
    else:
        fc.append(f"[0:a]volume={speech_vol},apad,atrim=0:{total:.3f},loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]")
    venc = (["-c:v", "h264_nvenc", "-preset", "p6", "-tune", "hq", "-rc", "vbr", "-cq", "19", "-b:v", "0",
             "-profile:v", "high"] if gpu else
            ["-c:v", "libx264", "-preset", "slow", "-crf", "18", "-profile:v", "high", "-level", "4.2"])
    cmd = [FFMPEG, "-y", "-v", "error"] + [x for i in inputs for x in i] + [
        "-filter_complex", ";".join(fc), "-map", "[vout]", "-map", "[aout]", *venc,
        "-pix_fmt", "yuv420p", "-r", str(FPS), "-g", str(FPS * 2), "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-t", f"{total:.3f}", "-movflags", "+faststart", str(out)]
    run(cmd, cwd=work)
    return total


# ----------------------------------------------------------------------------- one reel
def make_reel(client: str, reel: str, job_dir: Path, args) -> Path:
    t_start = time.time()
    brand = load_brand(client)
    job = load_job(job_dir)
    work = WORK / client / reel
    shutil.rmtree(work, ignore_errors=True)
    if work.exists():  # locked (e.g. open in Explorer) -> use a fresh folder
        work = WORK / client / f"{reel}_{int(time.time())}"
    work.mkdir(parents=True)
    (work / "fonts").mkdir()
    if (brand["dir"] / "fonts").exists():
        for f in (brand["dir"] / "fonts").glob("*.[ot]tf"):
            shutil.copy(f, work / "fonts" / f.name)

    clips = [(p, probe(p)) for p in media_in(job_dir)]
    clips = [(p, i) for p, i in clips if i["image"] or i.get("has_video")]
    if not clips:
        raise RuntimeError("no usable video or image files")
    refs = find_refs(client, reel)
    ref = analyze_refs(refs, work) if refs else None
    if ref:
        log(f"reference: {ref['count']} reel(s), ~{ref['duration']:.0f}s long, a cut every ~{ref['shot']:.1f}s")
    lang = job.get("language") or brand["language"]
    grade = GRADES.get(str(job.get("grade") or brand["grade"]).lower(), GRADES["natural"])
    music = resolve_music(job, job_dir, brand)

    # --- classify clips: talking (speech) vs b-roll
    talk, broll, transcripts = [], [], {}
    want_talk = job["mode"] in ("auto", "talking")
    for p, info in clips:
        if want_talk and info["audio"] and not info["image"]:
            tr = transcribe(p, args.model, lang)
            cover = sum(w["e"] - w["s"] for w in tr["words"]) / max(info["duration"], 0.1)
            if (len(tr["words"]) >= 6 and cover > 0.3) or (job["mode"] == "talking" and tr["words"]):
                transcripts[p] = tr
                talk.append((p, info))
                continue
        broll.append((p, info))
    mode = "talking" if talk else "broll"
    log(f"mode: {mode}  ({len(talk)} talking clip(s), {len(broll)} b-roll) | music: {music.name if music else 'none'}")

    parts, words_out, cutaways, t = [], [], [], 0.0
    beat = None
    if mode == "talking":
        for p, info in talk:
            segs = speech_segments(transcripts[p]["words"], info["duration"], float(job["max_gap"]))
            style = pick_style(job["style"], info, "talking")
            for s, e, ws in segs:
                zoom = 1.12 if job["zoom_cuts"] and len(parts) % 2 == 1 and style == "crop" else 1.0
                out = work / f"p{len(parts):03d}.mkv"
                d = render_segment(p, out, s, e - s, info, style=style, grade=grade, zoom=zoom)
                words_out += [{"w": w["w"], "s": w["s"] - s + t, "e": w["e"] - s + t} for w in ws]
                parts.append(out)
                t += d
        body_dur = t
        log(f"speech: {len(parts)} jump-cut segments, {body_dur:.1f}s (pauses and filler words removed)")
        if broll and job["cutaways"]:
            slots, st = [], 3.4
            while st + 1.8 < body_dur - 1.0:
                slots.append(st)
                st += 5.5
            sel = select_shots(broll_candidates(broll, 1.8), len(slots), len(broll))
            for i, (st, c) in enumerate(zip(slots, sel)):
                p, info = broll[c["clip"]]
                ln = min(1.8, c["max"]) if not info["image"] else 1.8
                out = work / f"cut{i:02d}.mkv"
                ln = render_segment(p, out, c["start"], ln, info, style=pick_style(job["style"], info, "broll"),
                                    grade=grade, video_only=True)
                cutaways.append((out, st, ln))
            log(f"b-roll cutaways: {len(cutaways)}")
        speech_vol = 1.0
    else:
        target = float(job["duration"] or (ref["duration"] if ref else 15))
        body_target = max(4.0, target - END_DUR + XFADE)
        if job["points"]:
            body_target = max(body_target, (3.3 if job["hook"] else 0.4) + 2.4 * len(job["points"]))
        unit = float(job["shot_length"] or (min(max(ref["shot"], 0.6), 4.0) if ref else 1.6))
        if music:
            beat = detect_beat(music)
            if beat:
                k = max(1, round(unit / beat["period"]))
                unit = k * beat["period"]
                log(f"music ~{beat['bpm']:.0f} BPM -> cutting every {k} beat(s) ({unit:.2f}s)")
        n = math.ceil(body_target / unit)
        sel = select_shots(broll_candidates(broll, unit), n, len(broll))
        if not sel:
            raise RuntimeError("could not find usable shots in the clips")
        each = unit
        if len(sel) < n:  # not enough material: hold each shot longer
            each = body_target / len(sel)
            if beat:
                each = max(1, round(each / beat["period"])) * beat["period"]
        bvol = job["broll_audio"]
        bvol = float(bvol) if bvol is not None else (0.0 if music else 1.0)
        cum, ideal, prev_f = 0.0, 0.0, 0
        for c in sel:
            p, info = broll[c["clip"]]
            want = each if not info["image"] else max(each, 1.6)
            d_target = min(want, c["max"])
            if beat and d_target < want and c["max"] >= beat["period"]:  # shortened shot: still end on a beat
                d_target = math.floor(d_target / beat["period"] + 1e-6) * beat["period"]
            ideal += d_target
            end_f = int(round(ideal * FPS))  # frame-exact cumulative timing keeps cuts on the beat
            nf, prev_f = max(1, end_f - prev_f), end_f
            out = work / f"p{len(parts):03d}.mkv"
            d = render_segment(p, out, c["start"], nf / FPS, info, style=pick_style(job["style"], info, "broll"),
                               grade=grade, audio_vol=bvol)
            parts.append(out)
            cum += d
        body_dur = cum
        speech_vol = 1.0
        log(f"b-roll: {len(parts)} shots, {body_dur:.1f}s")

    concat(parts, work / "body.mkv")  # body_dur is frame-exact (sum of segment frames)
    build_ass(work / "subs.ass", brand, job, words_out, body_dur, mode)

    logo_png, lx, ly = None, 0, 0
    if brand["logo"] and brand["logo_position"] != "none":
        lg = prep_logo(brand["logo"], 210, 120)
        logo_png = work / "logo.png"
        lg.save(logo_png)
        ly = 120
        lx = 50 if brand["logo_position"] == "top-left" else W - lg.width - 50
    end_png = None
    cta = job.get("cta") or brand["cta"]
    if job["end_card"]:
        end_png = work / "endcard.png"
        make_endcard(brand, cta, end_png)
    if music:
        shutil.copy(music, work / ("music" + music.suffix.lower()))
        music = work / ("music" + music.suffix.lower())

    out_dir = EXPORT / client
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M")
    base = f"{client if reel == 'reel' else reel}_{stamp}"
    out = out_dir / f"{base}.mp4"
    log("rendering final reel ...")
    total = final_render(work, body_dur, (logo_png, lx, ly), cutaways, end_png, music, beat,
                         speech_vol, float(job["music_volume"]), out, args.gpu)
    fix_loudness(out)
    run([FFMPEG, "-y", "-v", "error", "-ss", "1.3", "-i", out, "-frames:v", "1", "-vf", "scale=out_range=full",
         "-pix_fmt", "yuvj420p", "-q:v", "2", out_dir / f"{base}.jpg"])
    write_post_text(out_dir / f"{base}.txt", brand, job, words_out, cta)
    if not args.keep:
        shutil.rmtree(work, ignore_errors=True)
    log(f"done: Export/{client}/{out.name}  ({total:.1f}s, made in {time.time() - t_start:.0f}s)")
    return out


def measure_lufs(path: Path) -> float | None:
    r = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-i", str(path), "-vn", "-af", "ebur128=framelog=quiet",
                        "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
    return float(m[-1]) if m else None


def fix_loudness(out: Path, target: float = -14.0) -> None:
    """Second pass: nudge the mix to exactly -14 LUFS (Instagram/YouTube level) with a true-peak limiter."""
    I = measure_lufs(out)
    if I is None or I < -60 or abs(I - target) < 0.5:
        return
    tmp = out.with_name(out.stem + "_tmp.mp4")
    run([FFMPEG, "-y", "-v", "error", "-i", out, "-map", "0", "-c:v", "copy", "-af",
         f"volume={target - I:.2f}dB,alimiter=limit=0.89:level=false", "-c:a", "aac", "-b:a", "192k",
         "-movflags", "+faststart", tmp])
    os.replace(tmp, out)


def write_post_text(path: Path, brand: dict, job: dict, words: list, cta: str) -> None:
    lines = []
    if job.get("hook"):
        lines += [job["hook"], ""]
    if words:
        lines += [" ".join(w["w"] for w in words), ""]
    elif job["points"]:
        lines += [f"✅ {p}" for p in job["points"]] + [""]
    if brand["phone"]:
        lines.append(f"📞 {cta}: {brand['phone']}")
    if brand["website"]:
        lines.append(f"🌐 {brand['website']}")
    if brand["address"]:
        lines.append(f"📍 {brand['address']}")
    if brand["hashtags"]:
        lines += ["", brand["hashtags"]]
    path.write_text("\n".join(lines).strip() + "\n", "utf-8-sig")


# ----------------------------------------------------------------------------- discovery
def find_refs(client: str, reel: str) -> list[Path]:
    vids = lambda d: sorted(p for p in d.glob("*") if p.suffix.lower() in VIDEO_EXT) if d.is_dir() else []
    for d in ([REF / client / reel] if reel != "reel" else []) + [REF / client, REF]:
        v = vids(d)
        if v:
            return v
    return []


def discover(client_f: str | None, reel_f: str | None) -> list[tuple]:
    jobs = []
    if RAW.exists():
        if media_in(RAW) and not client_f:
            jobs.append(("general", "reel", RAW))
        for cdir in sorted(RAW.iterdir()):
            if not cdir.is_dir() or cdir.name.startswith(("_", ".")):
                continue
            if client_f and cdir.name.lower() != client_f.lower():
                continue
            if media_in(cdir):
                jobs.append((cdir.name, "reel", cdir))
            for sub in sorted(cdir.iterdir()):
                if sub.is_dir() and not sub.name.startswith(("_", ".")) and media_in(sub):
                    jobs.append((cdir.name, sub.name, sub))
    if reel_f:
        jobs = [j for j in jobs if j[1].lower() == reel_f.lower()]
    return jobs


def signature(client: str, reel: str, job_dir: Path) -> str:
    h = hashlib.md5(VERSION.encode())
    files = [p for p in job_dir.iterdir() if p.is_file()] + find_refs(client, reel)
    bdir = BRANDS / client
    if bdir.exists():
        files += [p for p in bdir.rglob("*") if p.is_file()]
    for p in sorted(files):
        st = p.stat()
        h.update(f"{p.name}|{st.st_size}|{st.st_mtime}".encode())
    return h.hexdigest()


def main() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    ap = argparse.ArgumentParser(description="Raw clips -> branded 9:16 reels")
    ap.add_argument("client", nargs="?")
    ap.add_argument("reel", nargs="?")
    ap.add_argument("--force", action="store_true", help="remake even if nothing changed")
    ap.add_argument("--gpu", action="store_true", help="encode with NVIDIA NVENC (faster)")
    ap.add_argument("--keep", action="store_true", help="keep work files in .work/")
    ap.add_argument("--model", default="small", help="speech model: base | small | medium")
    ap.add_argument("--list", action="store_true", help="list what would be made")
    args = ap.parse_args()
    for d in (RAW, REF, EXPORT, BRANDS, MUSIC):
        d.mkdir(exist_ok=True)

    jobs = discover(args.client, args.reel)
    if not jobs:
        print("Nothing to make. Put clips in Raw/<client>/ (or Raw/<client>/<reel-name>/).")
        return
    made, skipped, failed = 0, 0, []
    for client, reel, job_dir in jobs:
        state_f = EXPORT / client / ".made.json"
        state = json.loads(state_f.read_text("utf-8")) if state_f.exists() else {}
        sig = signature(client, reel, job_dir)
        if args.list:
            print(f"{client}/{reel}: {'up to date' if state.get(reel) == sig else 'NEW / CHANGED'}")
            continue
        if state.get(reel) == sig and not args.force:
            skipped += 1
            continue
        print(f"\n==> {client} / {reel}", flush=True)
        try:
            make_reel(client, reel, job_dir, args)
            state[reel] = signature(client, reel, job_dir)
            state_f.parent.mkdir(parents=True, exist_ok=True)
            state_f.write_text(json.dumps(state, indent=1), "utf-8")
            made += 1
        except Exception as e:  # keep going with the other reels
            failed.append(f"{client}/{reel}")
            print(f"   FAILED: {e}", flush=True)
    if not args.list:
        print(f"\nMade {made} reel(s), {skipped} unchanged skipped" + (f", FAILED: {', '.join(failed)}" if failed else ""))


if __name__ == "__main__":
    main()
