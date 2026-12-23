"""Any-type reel builder: informative, funny, product, trending, quiz, offer, before/after, story, talking ...

  .venv\\Scripts\\python.exe create.py types
  .venv\\Scripts\\python.exe create.py new        <client> <reel> --type funny-chat
  .venv\\Scripts\\python.exe create.py transcribe <client> <reel> --file voice.mp3 [--language gu]
  .venv\\Scripts\\python.exe create.py build      <client> <reel>
  .venv\\Scripts\\python.exe create.py render     <client> <reel> [--draft] [--no-music]

The whole reel is one file, Raw/<client>/<reel>/reel.json. See REEL-TYPES.md.
"""
import argparse, hashlib, json, re, shutil, subprocess, sys
from pathlib import Path

import testimonial as tm
from testimonial import ROOT, FPS, W, H, SR, die, run

KIT = ROOT / "templates" / "reels"
VIDEO = tm.VIDEO
END, TAIL = 4.0, .5         # end card seconds | extra footage under the next transition
LOOKS = ("clean", "bold", "playful", "premium", "neon")
BGS = ("primary", "accent", "dark", "light", "white", "black")
MOVES = ("circle", "slide", "zoom", "fade", "cut")
# scene type -> (needs one of, optional)
COMMON = {"type", "dur", "to", "bg", "in", "sfx", "sticker", "back", "backFrom", "emoji"}
TYPES = {
    "text": (["text"], ["sub"]),
    "clip": (["src"], ["from", "speed", "volume", "captions", "text", "pos", "fit", "zoomAt", "shake"]),
    "meme": (["text", "src"], ["from", "speed", "volume", "zoomAt", "shake"]),
    "chat": (["messages"], ["name"]),
    "list": (["items"], ["title", "icon", "at"]),
    "tip": (["title"], ["number", "text", "src", "from"]),
    "compare": (["left", "right"], []),
    "stat": (["value"], ["prefix", "suffix", "label"]),
    "chart": (["bars"], ["title", "unit"]),
    "quiz": (["question", "options", "answer"], ["reveal"]),
    "product": (["src"], ["name", "price", "oldPrice", "badge", "features", "cut", "at"]),
    "quote": (["text"], ["by"]),
    "beats": (["items"], ["every"]),
}
TOP = {"style", "music", "voice", "voiceAt", "language", "fix", "highlight", "beatSync", "bpm", "cover", "progress", "handle", "end", "scenes", "about"}


def words_in(*xs): return sum(len(str(x).split()) for x in xs if x)
def label(x): return x if isinstance(x, str) else x.get("text", "")


def check(r):
    """readable errors for typing mistakes, before any slow work"""
    if set(r) - TOP: die(f"reel.json: unknown key {sorted(set(r) - TOP)}. Known: {sorted(TOP)}")
    if r.get("style", "clean") not in LOOKS: die(f"style must be one of {LOOKS}")
    if not r.get("scenes"): die("reel.json has no scenes")
    import sound
    for i, s in enumerate(r["scenes"], 1):
        ty = s.get("type")
        if ty not in TYPES: die(f"scene {i}: type '{ty}' is unknown. Use: {', '.join(TYPES)}")
        need, opt = TYPES[ty]; miss = [k for k in need if s.get(k) in (None, "", [])]
        if miss: die(f"scene {i} ({ty}) needs {miss}")
        if set(s) - COMMON - set(need) - set(opt): die(f"scene {i} ({ty}): unknown key {sorted(set(s) - COMMON - set(need) - set(opt))}. Allowed: {sorted(set(need) | set(opt) | COMMON)}")
        if s.get("bg") and s["bg"] not in BGS and not re.fullmatch(r"#[0-9A-Fa-f]{6}", s["bg"]): die(f"scene {i}: bg must be one of {BGS} or a colour like #FF6600")
        if s.get("in", "cut") not in MOVES: die(f"scene {i}: in must be one of {MOVES}")
        if ty == "quiz" and not 0 <= s["answer"] < len(s["options"]): die(f"scene {i}: answer is the option number, first option = 0")
        for k, m in (("list", 6), ("chart", 6), ("quiz", 4)):
            n = len(s.get({"list": "items", "chart": "bars", "quiz": "options"}[k], []))
            if ty == k and n > m: die(f"scene {i}: at most {m} entries fit on the screen ({n} given). Split it into two scenes.")
        for x in sounds(s):
            if x["name"] not in sound.SFX: die(f"scene {i}: sound '{x['name']}' is unknown. Use: {', '.join(sound.SFX)}")


def sounds(s):
    x = s.get("sfx")
    if x in (None, "none"): return []
    return [dict(name=y, at=0) if isinstance(y, str) else dict(name=y["name"], at=y.get("at", 0)) for y in (x if isinstance(x, list) else [x])]


def reading_time(s):
    """seconds a viewer needs, when the scene has no dur"""
    ty = s["type"]
    if ty == "list": return 1.3 + sum(.55 + .22 * words_in(label(x)) for x in s["items"])
    if ty == "chat": return .8 + sum(.75 + .2 * words_in(label(x)) for x in s["messages"])
    if ty == "compare": return 3.6 if s["left"].get("src") else 1.4 + .3 * words_in(*(x for k in ("left", "right") for x in [s[k].get("title"), *s[k].get("items", [])]))
    if ty == "quiz": return 3.4 + .25 * words_in(s["question"], *s["options"]) + 1.4
    if ty == "chart": return 2 + .5 * len(s["bars"])
    if ty == "product": return 2.6 + .7 * len(s.get("features", []))
    if ty in ("clip", "meme"): return max(2.4, .8 + .3 * words_in(s.get("text")))
    return max(1.9, .9 + .32 * words_in(s.get("text"), s.get("title"), s.get("sub"), s.get("label"), s.get("by")))


def timeline(r, bpm):
    """frame-exact scene times, snapped to the beat, plus the moment every item appears"""
    beat = 60 / bpm if bpm else 0; snap = bool(beat) and r.get("beatSync", not r.get("voice")); t = 0.0; out = []
    for i, s in enumerate(r["scenes"], 1):
        s = dict(s); ty = s["type"]
        if ty == "beats": end = t + len(s["items"]) * (beat or .5) * s.get("every", 1)
        elif "to" in s: end = s["to"]
        else:
            end = t + (s.get("dur") or reading_time(s))
            if snap and not s.get("captions"): end = max(t + beat, round(end / beat) * beat)
        a, b = round(t * FPS), round(end * FPS)
        if b - a < 6: die(f"scene {i}: it would end at {end:.2f}s but starts at {t:.2f}s")
        d = (b - a) / FPS; n = len(s.get({"list": "items", "chat": "messages", "chart": "bars", "product": "features", "quiz": "options", "beats": "items"}.get(ty, "-"), []))
        if ty == "compare": n = max(len(s["left"].get("items", [])), len(s["right"].get("items", []))) * 2
        if s.get("at"):
            if len(s["at"]) != n: die(f"scene {i}: 'at' needs {n} times (seconds from the start of the scene)")
            times = s["at"]
        elif ty == "beats": times = [round(round((t + k * (beat or .5) * s.get("every", 1)) * FPS) / FPS - a / FPS, 3) for k in range(n)]
        elif ty == "quiz": times = [.5 + .22 * k for k in range(n)]
        elif ty == "chart": times = [.4 + .2 * k for k in range(n)]
        else:
            t0 = {"chat": .35, "product": .9}.get(ty, .55); gap = min(1.1 if ty != "chat" else 9, max(.12, (d - t0 - .7) / max(1, n))); times = [round(t0 + gap * k, 3) for k in range(n)]
        s.update(times=times, **{"from_": s.get("from", 0)}); s["from"], s["to"] = a / FPS, b / FPS
        if ty == "quiz": s["reveal"] = s.get("reveal") or round(d - 1.5, 3)
        t = b / FPS if not snap else end; out.append(s)
    return out, round(t * FPS)


# ------------------------------------------------------------------ media
def prep_clip(d, src, start, dur, speed, full, fit):
    p = d / src
    if not p.exists(): die(f"{p} not found")
    key = hashlib.md5(f"{src}|{p.stat().st_size}|{p.stat().st_mtime}|{start}|{dur}|{speed}|{full}|{fit}|1".encode()).hexdigest()[:12]
    out = d / "_b" / f"{key}.mp4"
    if out.exists(): return f"_b/{out.name}"
    out.parent.mkdir(exist_ok=True); print(f"clip: {src} from {start}s")
    if full and fit == "blur": vf = f"split[a][b];[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},gblur=40,eq=brightness=-0.12[c];[b]scale={W}:{H}:force_original_aspect_ratio=decrease:force_divisible_by=2[e];[c][e]overlay=(W-w)/2:(H-h)/2"
    elif full: vf = f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}"
    else: vf = f"scale={W}:-2:flags=lanczos"
    has = run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", p], capture_output=True, text=True).stdout.strip()
    tempo = []; q = speed
    while q < .5: tempo.append("atempo=0.5"); q /= .5
    while q > 2: tempo.append("atempo=2"); q /= 2
    tempo.append(f"atempo={q}")
    au = (["-map", "0:a:0", "-af", ",".join(tempo) + f",highpass=f=70,loudnorm=I=-16:TP=-1.5,aresample={SR},apad"] if has else [])
    tmp = out.with_suffix(".part.mp4")
    run(["ffmpeg", "-v", "error", "-y", "-ss", start, "-i", p, "-map", "0:v:0", "-vf", f"setpts=PTS/{speed},fps={FPS},{vf},tpad=stop_mode=clone:stop_duration=60,format=yuv420p", *au, "-t", round(dur + TAIL, 3), "-c:v", "libx264", "-crf", 16, "-preset", "veryfast", "-g", 15, "-c:a", "aac", "-b:a", "192k", tmp])
    tmp.replace(out); return f"_b/{out.name}"


def cut_plain(src, out):
    """remove a plain (white / one colour) background from a product photo"""
    import numpy as np
    from PIL import Image, ImageFilter, ImageOps
    from scipy import ndimage as nd
    im = ImageOps.exif_transpose(Image.open(src))
    if im.mode in ("RGBA", "LA", "PA") and np.asarray(im.convert("RGBA"))[..., 3].min() < 200: im = im.convert("RGBA"); im.crop(im.getbbox()).save(out); return
    im = im.convert("RGB"); im.thumbnail((1400, 1400)); x = np.asarray(im, np.float32); edge = np.concatenate([x[:6].reshape(-1, 3), x[-6:].reshape(-1, 3), x[:, :6].reshape(-1, 3), x[:, -6:].reshape(-1, 3)])
    bg = np.median(edge, 0)
    if (np.abs(edge - bg).max(1) > 40).mean() > .35: die(f"{Path(src).name}: the background is not one plain colour. Use a photo on white, a transparent PNG, or leave out 'cut'.")
    lab, n = nd.label(np.abs(x - bg).max(2) < 26); keep = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); mask = ~np.isin(lab, keep[keep > 0])
    a = Image.fromarray((nd.binary_erosion(mask, iterations=1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)); im.putalpha(a); im.crop(a.getbbox() or (0, 0, *im.size)).save(out)


def media(d, scenes):
    def one(o, k, s, full=False, start=0.0):
        src = o.get(k)
        if not src: return
        if Path(src).suffix.lower() in VIDEO: o[k] = prep_clip(d, src, start, s["to"] - s["from"], float(s.get("speed", 1)), full, s.get("fit", "crop"))
        elif not (d / src).exists(): die(f"{d / src} not found")
    for s in scenes:
        for k in ("left", "right"):
            if k in s: s[k] = dict(s[k]); one(s[k], "src", s, full=True)
        if s["type"] == "beats": s["items"] = [x if isinstance(x, str) else dict(x) for x in s["items"]]; [one(x, "src", s, full=True, start=x.get("from", 0)) for x in s["items"] if isinstance(x, dict)]
        if s["type"] == "product" and s.get("cut"):
            if not (d / s["src"]).exists(): die(f"{d / s['src']} not found")
            (d / "_b").mkdir(exist_ok=True); out = d / "_b" / (Path(s["src"]).stem + ".cut.png"); (tm.cut_photo if s["cut"] == "person" else cut_plain)(d / s["src"], out); s["src"] = f"_b/{out.name}"
        else: one(s, "src", s, full=s["type"] == "clip", start=s["from_"])
        if s.get("back"): one(s, "back", {**s, "speed": 1, "fit": "crop"}, full=True, start=s.get("backFrom", 0))


# ------------------------------------------------------------------ speech
def speech(d, name, lang, hint, model=""):
    p = d / name
    if not p.exists(): die(f"{p} not found")
    j = p.with_suffix(".words.json")
    if not j.exists() or j.stat().st_mtime < p.stat().st_mtime or model:
        print(f"speech to text: {name} (language {lang or 'auto'})"); run([sys.executable, ROOT / "Remotion" / "scripts" / "words.py", p, j, lang or "", hint or "", model or ""])
    return [dict(w=c["text"].strip(), t=c["startMs"] / 1000, e=c["endMs"] / 1000) for c in json.loads(j.read_text(encoding="utf-8")) if c["text"].strip()]


def captions(d, r, scenes, frames, lang, hint):
    norm = lambda w: re.sub(r"[^\w\u0900-\u0AFF]", "", w.lower())
    fix = {norm(k): v for k, v in (r.get("fix") or {}).items()}; hot = {norm(w) for w in r.get("highlight") or []}; out = []
    if r.get("voice"): out += [{**w, "t": w["t"] + r.get("voiceAt", 0), "e": w["e"] + r.get("voiceAt", 0)} for w in speech(d, r["voice"], lang, hint)]
    for s in scenes:
        if s["type"] == "clip" and s.get("captions"):
            sp = float(s.get("speed", 1)); at = lambda x: s["from"] + (x - s["from_"]) / sp
            out += [dict(w=w["w"], t=max(s["from"], at(w["t"])), e=min(s["to"], at(w["e"]))) for w in speech(d, s["raw"], lang, hint) if s["from"] - .05 <= at(w["t"]) and at((w["t"] + w["e"]) / 2) < s["to"]]
    res = []
    for w in sorted(out, key=lambda w: w["t"]):
        if w["t"] >= frames / FPS: continue
        k = norm(w["w"]); tail = re.search(r"[.,!?।]*$", w["w"]).group(); w["w"] = fix[k] + tail if k in fix else w["w"]
        res.append(dict(w=w["w"], t=round(w["t"], 3), e=round(w["e"], 3), **({"hot": 1} if k in hot or norm(w["w"]) in hot else {})))
    return res


# ------------------------------------------------------------------ audio
def audio(d, r, scenes, frames, total, mood):
    import numpy as np, sound
    from scipy.io import wavfile
    N = int(total * SR); body = frames / FPS; mus = np.zeros((2, N)); save = lambda name, x: wavfile.write(d / name, SR, (np.clip(x.T, -1, 1) * 32767).astype(np.int16))
    if mood in sound.BPM: print(f"audio: composing '{mood}' music"); mus = sound.compose(mood, total)
    elif mood != "none":
        if not (d / mood).exists(): die(f"music: '{mood}' is not a mood ({', '.join(sound.BPM)}), 'none', or a file in {d}")
        x = np.frombuffer(run(["ffmpeg", "-v", "error", "-stream_loop", -1, "-i", d / mood, "-t", total, "-ac", 2, "-ar", SR, "-f", "f32le", "-"], capture_output=True).stdout, np.float32).reshape(-1, 2).T; n = min(N, x.shape[1]); mus[:, :n] = x[:, :n]
    pk = np.abs(mus).max()
    if pk: mus = mus * (.55 / pk)
    duck = np.ones(N)                                    # music steps back under speech
    talk = [(w["t"], w["e"]) for w in r["_words"]] + [(s["from"], s["to"]) for s in scenes if s["type"] in ("clip", "meme") and s.get("volume", 0) > .3 and not s.get("captions")]
    for a, b in talk: duck[max(0, int((a - .15) * SR)):int((b + .3) * SR)] = .3
    k = int(.18 * SR); duck = np.convolve(np.pad(duck[::48], k // 48, mode="edge"), np.ones(k // 48 * 2 + 1) / (k // 48 * 2 + 1), "valid"); duck = np.interp(np.arange(N), np.arange(len(duck)) * 48, duck)
    mus = mus * duck; fo = int(1.2 * SR); mus[:, -fo:] *= np.linspace(1, 0, fo); save("music.wav", mus)

    fx = np.zeros((2, N + SR * 3)); bank = {}
    def add(name, t, g):
        x = bank.setdefault(name, sound.effect(name)); i = max(0, int(t * SR))
        if i < N: fx[:, i:i + len(x)] += x * g
    for i, s in enumerate(scenes):
        a = s["from"]; ty = s["type"]
        for x in sounds(s): add(x["name"], a + x["at"], .7)
        if s.get("sfx") == "none": continue
        if i and s.get("in") != "cut" and ty != "beats": add("whoosh", a - .22, .3)
        if ty in ("list", "chat", "product", "compare", "quiz"): [add("pop", a + x, .3) for x in s["times"]]
        if ty == "stat": [add("tick", a + .2 + .09 * j, .16) for j in range(12)]; add("ding", a + 1.3, .3)
        if ty == "chart": [add("tick", a + x, .3) for x in s["times"]]
        if ty == "quiz": [add("tick", a + x, .25) for x in np.arange(s["times"][-1] + .5, s["reveal"], .5)]; add("ding", a + s["reveal"], .5)
        if ty == "beats": [add("click", a + x, .3) for x in s["times"]]
        if ty == "product": add("boom", a + .15, .45)
        for z in ([s["zoomAt"]] if s.get("zoomAt") is not None else []): add("boom", a + z, .6)
    if total > body: add("whoosh", body - .22, .4); add("ding", body + .6, .25)
    save("sfx.wav", fx[:, :N])


# ------------------------------------------------------------------ steps
def load(d):
    p = d / "reel.json"
    if not p.exists(): die(f"{p} not found. Start with: create.py new <client> <reel> --type <type>")
    try: r = json.loads(p.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as e: die(f"reel.json is not valid JSON: {e}")
    check(r); return r


def types(_a):
    for p in sorted(KIT.glob("*.json")): print(f"{p.stem:14} {json.loads(p.read_text(encoding='utf-8')).get('about', '')}")


def new(a):
    src = KIT / f"{a.type}.json"
    if not a.type or not src.exists(): die(f"--type must be one of: {', '.join(p.stem for p in sorted(KIT.glob('*.json')))}")
    d = ROOT / "Raw" / a.client / a.reel; d.mkdir(parents=True, exist_ok=True); (d / ".remotion").touch()
    if (d / "reel.json").exists(): die(f"{d / 'reel.json'} already exists. Pick another reel name or edit that file.")
    text = src.read_text(encoding="utf-8"); (d / "reel.json").write_text(text, encoding="utf-8")
    for m in sorted(set(re.findall(r'"(?:src|back|voice)":\s*"([^"]+)"', text))):
        if (KIT / "media" / m).exists() and not (d / m).exists(): shutil.copy2(KIT / "media" / m, d / m)
    if not (ROOT / "Brands" / a.client / "brand.yaml").exists(): print(f"note: Brands/{a.client}/brand.yaml is missing. Copy Brands/demo-clinic and fill it in.")
    print(f"made {d / 'reel.json'}. Replace the example words and pictures, then: create.py build {a.client} {a.reel}")


def build(a):
    import sound
    d = tm.folder(a); r = load(d); b = tm.brand_cfg(a.client); lang = r.get("language") or b.get("language") or ""; mood = r.get("music", {"playful": "funny", "premium": "calm", "neon": "tech"}.get(r.get("style"), "upbeat"))
    scenes, frames = timeline(r, r.get("bpm") or sound.BPM.get(mood))
    for s in scenes: s["raw"] = s.get("src")
    r["_words"] = captions(d, r, scenes, frames, lang, b.get("name")); media(d, scenes)
    voice = r.get("voice")
    if voice:                                      # same loudness whatever the microphone
        (d / "_b").mkdir(exist_ok=True); run(["ffmpeg", "-v", "error", "-y", "-i", d / voice, "-vn", "-af", f"highpass=f=75,loudnorm=I=-15:TP=-1.5,aresample={SR}", "-ac", 1, "-c:a", "pcm_s16le", d / "_b" / "speech.wav"]); voice = "_b/speech.wav"
    end = r.get("end", {}); total = frames / FPS + (END if end is not False else 0)
    print(f"{len(scenes)} scenes, {total:.1f}s: " + " | ".join(f"{s['from']:.1f} {s['type']}" for s in scenes)); audio(d, r, scenes, frames, total, mood)
    used = {Path(x).name for x in re.findall(r"_b/[^\"]+", json.dumps(scenes))} | {"speech.wav"}
    for p in (d / "_b").glob("*") if (d / "_b").exists() else []:
        if p.name not in used: p.unlink()          # layers of earlier builds
    data = dict(brand=a.client, style=r.get("style", "clean"), total=total, frames=frames, cover=r.get("cover", 1.0), words=r["_words"], progress=bool(r.get("progress")), handle=r.get("handle"), voice=voice, voiceAt=r.get("voiceAt", 0),
                end=None if end is False else end, scenes=[{k: v for k, v in s.items() if k not in ("raw", "from_", "sfx", "backFrom", "dur", "at")} for s in scenes])
    proj = ROOT / "Remotion" / "src" / "projects" / a.client; proj.mkdir(parents=True, exist_ok=True)
    (proj / f"_{a.reel}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    (proj / f"{a.reel}.tsx").write_text(f'// Made by create.py. Edit Raw/{a.client}/{a.reel}/reel.json, not this file.\nimport {{ anyReel, type AnyReel }} from "../../templates/any";\nimport data from "./_{a.reel}.json";\n\nexport default anyReel(data as unknown as AnyReel);\n', encoding="utf-8")
    print(f"\nready. Next: create.py render {a.client} {a.reel}")


def transcribe(a):
    d = tm.folder(a); b = tm.brand_cfg(a.client)
    if not a.file: die("--file is missing: the voice-over or clip to write down")
    ws = speech(d, a.file, a.language or b.get("language") or "", b.get("name"), a.model); line = []
    for i, w in enumerate(ws):
        line.append(f"{w['w']}@{w['t']:.2f}")
        if i + 1 == len(ws) or re.search(r"[.?!।]$", w["w"]) or ws[i + 1]["t"] - w["e"] > .7: print("  ".join(line)); line = []


def render(a):
    d = tm.folder(a); r = load(d)
    sys.exit(subprocess.run(["node", "scripts/make.mjs", a.client, a.reel, f"--cover={r.get('cover', 1.0)}"] + ["--draft"] * a.draft + ["--no-music"] * a.no_music, cwd=ROOT / "Remotion").returncode)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("step", choices=["types", "new", "transcribe", "build", "render"]); ap.add_argument("client", nargs="?"); ap.add_argument("reel", nargs="?")
    ap.add_argument("--type"); ap.add_argument("--file"); ap.add_argument("--language"); ap.add_argument("--model"); ap.add_argument("--draft", action="store_true"); ap.add_argument("--no-music", action="store_true")
    a = ap.parse_args()
    if a.step != "types" and not all(x and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]*", x) for x in (a.client, a.reel)): die("give a client and a reel name, using only letters, numbers and -")
    dict(types=types, new=new, transcribe=transcribe, build=build, render=render)[a.step](a)
