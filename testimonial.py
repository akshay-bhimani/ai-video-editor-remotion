"""Testimonial reel builder: one talking clip -> cut, cleaned, captioned reel with words BEHIND the speaker.

  .venv\\Scripts\\python.exe testimonial.py transcribe <client> <reel> [--language gu] [--model medium]
  .venv\\Scripts\\python.exe testimonial.py build      <client> <reel> [--force]
  .venv\\Scripts\\python.exe testimonial.py render     <client> <reel> [--draft] [--no-music]

Files in Raw/<client>/<reel>/ :
  the clip, story.json (the edit: see templates/story.example.json and TESTIMONIAL.md), img/ (photos)
transcribe writes transcript.txt + transcript.json. build makes layers/ and the Remotion project. render exports.

AI models (tools/, fetched by setup.ps1): Robust Video Matting (cutout), DeepFilterNet (noise removal).
Everything runs on this PC. No footage is uploaded.
"""
import argparse, hashlib, json, os, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RVM = ROOT / "tools" / "rvm_mobilenetv3_fp32.onnx"
DFN = ROOT / "tools" / "deep-filter.exe"
FPS, W, H, SR, CTA = 30, 1080, 1920, 48000, 4.6
VIDEO = {".mp4", ".mov", ".m4v", ".mkv", ".webm"}
sys.stdout.reconfigure(encoding="utf-8")


def die(m): sys.exit(f"ERROR: {m}")
def run(cmd, **k): return subprocess.run([str(c) for c in cmd], check=True, **k)


def folder(a):
    d = ROOT / "Raw" / a.client / a.reel
    if not d.is_dir(): die(f"{d} not found. Put the clip there first.")
    (d / ".remotion").touch()      # tells reel.py to skip this folder
    return d


def find_clip(d, story=None):
    if story and story.get("clip"):
        p = d / story["clip"]
        return p if p.exists() else die(f"clip {p} not found")
    c = [p for p in sorted(d.iterdir()) if p.suffix.lower() in VIDEO and p.name not in ("edit.mp4", "person.webm")]
    return c[0] if c else die(f"no video in {d}")


def brand_cfg(client):
    import yaml
    p = ROOT / "Brands" / client / "brand.yaml"
    if not p.exists(): die(f"{p} not found. Copy Brands/demo-clinic and fill it in.")
    return yaml.safe_load(p.read_text(encoding="utf-8")) or {}


# ------------------------------------------------------------------ transcribe
def transcribe(a):
    import numpy as np
    from faster_whisper import WhisperModel
    d = folder(a); clip = find_clip(d); b = brand_cfg(a.client)
    lang = a.language or b.get("language") or None
    size = a.model or ("small" if lang in (None, "en") else "medium")
    print(f"speech model '{size}', language {lang or 'auto'} ...")
    pcm = run(["ffmpeg", "-v", "error", "-i", clip, "-af", "highpass=f=90,loudnorm", "-ac", 1, "-ar", 16000, "-f", "f32le", "-"], capture_output=True).stdout
    m = WhisperModel(size, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
    segs, info = m.transcribe(np.frombuffer(pcm, np.float32), language=lang, word_timestamps=True, beam_size=5, initial_prompt=b.get("name") or None)
    out, txt = [], [f"# {clip.name} | {info.language} ({info.language_probability:.0%}) | model {size}", "# Check every word against the audio before using it on screen.", ""]
    for s in segs:
        ws = [dict(w=w.word.strip(), s=round(w.start, 2), e=round(w.end, 2), p=round(w.probability, 2)) for w in s.words or []]
        out.append(dict(start=round(s.start, 2), end=round(s.end, 2), text=s.text.strip(), words=ws))
        txt += [f"[{s.start:6.2f} - {s.end:6.2f}] {s.text.strip()}", "    " + "  ".join(f"{w['w']}@{w['s']:.2f}{'?' if w['p'] < .5 else ''}" for w in ws)]
    (d / "transcript.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    (d / "transcript.txt").write_text("\n".join(txt), encoding="utf-8")
    print("\n".join(txt)); print(f"\nsaved {d / 'transcript.txt'}  ('?' = the model was unsure)")


# ------------------------------------------------------------------ timeline
def load_story(d):
    p = d / "story.json"
    if not p.exists(): die(f"{p} not found. Start from templates/story.example.json")
    try: st = json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e: die(f"story.json is not valid JSON: {e}")
    t, scenes = 0, []
    for i, sc in enumerate(st.get("scenes") or die("story.json has no scenes")):
        start, words, clips = t, [], []
        for c in sc["clips"]:
            fa, fb = round(c["in"] * FPS), round(c["out"] * FPS)
            if fb <= fa: die(f"scene {i + 1}: 'out' must be after 'in'")
            ws = [dict(w=w, t=round((t + s * FPS - fa) / FPS, 3)) for w, s in c.get("words", [])]
            for (w, s) in c.get("words", []):
                if not c["in"] - .3 <= s <= c["out"] + .05: die(f"scene {i + 1}: word '{w}' at {s}s is outside its clip {c['in']}-{c['out']}s")
            for j, w in enumerate(ws): w["e"] = ws[j + 1]["t"] if j + 1 < len(ws) else round((t + fb - fa) / FPS, 3)
            clips.append(dict(src=fa, n=fb - fa, at=t)); words += ws; t += fb - fa
        g = sc.get("graphics") or []
        scenes.append({**sc, "bg": sc.get("bg", "wall"), "graphics": g, "clips": clips, "words": words, "from": start / FPS, "to": t / FPS})
    return st, scenes, t


def at(sc, i):
    """reel time of a graphic: word number in the scene (0 = first), or the scene start"""
    if i is None: return sc["from"]
    if i >= len(sc["words"]): die(f"graphic points at word {i}, but that scene has {len(sc['words'])} words (count from 0)")
    return sc["words"][i]["t"]


# ------------------------------------------------------------------ audio
def build_audio(d, clip, st, scenes, frames, L):
    import numpy as np
    from scipy import signal as sg
    from scipy.io import wavfile
    print("audio: noise removal + voice chain")
    raw = L / "voice_in.wav"
    run(["ffmpeg", "-v", "error", "-y", "-i", clip, "-vn", "-af", "highpass=f=70,loudnorm=I=-20:TP=-2", "-ac", 1, "-ar", SR, "-c:a", "pcm_s16le", raw])
    clean = L / "dn" / "voice_in.wav"; clean.parent.mkdir(exist_ok=True)
    if DFN.exists() and st.get("denoise", True): run([DFN, "--atten-lim-db", 26, "--pf", "-o", clean.parent, raw], capture_output=True)
    else:
        print("  tools/deep-filter.exe missing or off: using the simpler ffmpeg noise filter")
        run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", "afftdn=nr=14:nf=-42", "-c:a", "pcm_s16le", clean])
    _, v = wavfile.read(clean); v = v.astype(np.float32) / 32768
    body = frames / FPS; total = body + CTA; N = int(total * SR); rng = np.random.default_rng(7)
    cut = np.zeros(N, np.float32); fd = int(.012 * SR); ramp = np.linspace(0, 1, fd)
    for sc in scenes:
        for c in sc["clips"]:
            i = int(c["src"] / FPS * SR); n = int(c["n"] / FPS * SR); x = v[i:i + n].copy()
            if len(x) < 2 * fd: continue
            act = x[np.abs(x) > .01]; r = float(np.sqrt((act ** 2).mean())) if len(act) else .1
            x *= np.clip(.12 / r, .6, 1.9); x[:fd] *= ramp; x[-fd:] *= ramp[::-1]
            p = int(c["at"] / FPS * SR); cut[p:p + len(x)] += x
    wavfile.write(L / "cut.wav", SR, cut)
    run(["ffmpeg", "-v", "error", "-y", "-i", L / "cut.wav", "-af",
         "highpass=f=85,equalizer=f=280:t=q:w=1.1:g=-2.5,equalizer=f=130:t=q:w=1:g=1.5,equalizer=f=3200:t=q:w=1.1:g=3,highshelf=f=8500:g=2.5,"
         "deesser=i=0.25,acompressor=threshold=-22dB:ratio=3:attack=8:release=140:makeup=3dB,loudnorm=I=-15:TP=-1.5:LRA=7,aresample=48000",
         "-ac", 1, "-c:a", "pcm_s16le", d / "speech.wav"])
    _, voice = wavfile.read(d / "speech.wav"); voice = np.pad(voice.astype(np.float32) / 32768, (0, N))[:N]
    b, a_ = sg.butter(1, 5 / (SR / 2)); duck = 1 - .52 * np.clip(sg.filtfilt(b, a_, np.abs(voice)) * 9, 0, 1)

    A = np.zeros((2, N + SR * 5))
    def add(x, t, g=1.0, pan=0.0):
        i = int(t * SR)
        if 0 <= i < N: A[0, i:i + len(x)] += x * g * np.sqrt((1 - pan) / 2); A[1, i:i + len(x)] += x * g * np.sqrt((1 + pan) / 2)
    def save(name, x): wavfile.write(d / name, SR, (np.clip(x.T, -1, 1) * 32767).astype(np.int16))
    tt = lambda s: np.arange(int(s * SR)) / SR
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    def env(n, u, w):
        e = np.ones(n); u, w = int(u * SR), int(w * SR); e[:u] = np.linspace(0, 1, u) ** 1.5; e[-w:] *= np.linspace(1, 0, w) ** 1.5; return e
    def noise(s, lo, hi, dec):
        b, a = sg.butter(2, [lo / (SR / 2), hi / (SR / 2)], "band"); t = tt(s); return sg.lfilter(b, a, rng.standard_normal(len(t))) * np.exp(-t * dec)
    def pad(m, s, cutf):
        t = tt(s); x = sum(sg.sawtooth(2 * np.pi * hz(m) * (1 + q) * t + rng.random() * 6) for q in (-.004, 0, .0045)) / 3
        b, a = sg.butter(2, cutf / (SR / 2)); return sg.lfilter(b, a, x) * env(len(t), .35, .6)
    def pluck(m, s=1.1):
        t = tt(s); f = hz(m); return (np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t * 9) * np.sin(4 * np.pi * f * t)) + .25 * np.sin(4 * np.pi * f * t) * np.exp(-t * 6)) * np.exp(-t * 4.2) * np.minimum(1, t / .004)
    def thud(s, f, k, g, dec): t = tt(s); return np.sin(2 * np.pi * (f * t + k * (1 - np.exp(-t * g)))) * np.exp(-t * dec)

    own = st.get("music")
    if own and own != "none":
        print(f"audio: your track {own}")
        x = np.frombuffer(run(["ffmpeg", "-v", "error", "-stream_loop", -1, "-t", total, "-i", d / own, "-ac", 2, "-ar", SR, "-f", "f32le", "-"], capture_output=True).stdout, np.float32).reshape(-1, 2).T
        mus = np.zeros((2, N)); n = min(N, x.shape[1]); mus[:, :n] = x[:, :n]
    elif own == "none": mus = np.zeros((2, N))
    else:
        print("audio: composing an original music bed")
        beat = 60 / 96; bar = beat * 4; prog = [(38, [62, 66, 69, 73]), (35, [59, 62, 66, 69]), (31, [55, 59, 62, 66]), (33, [57, 61, 64, 69])]
        lift = next((s["from"] for s in scenes if s.get("lift")), body * .5); hook_end = scenes[max(0, int(st.get("hookScenes", 1)) - 1)]["to"]
        t0 = lift - np.ceil(lift / bar) * bar; k = 0
        while t0 + k * bar < total:
            t = t0 + k * bar; ba, ch = prog[k % 4]; up = t >= lift - .01; hook = t < hook_end - .5
            for j, m in enumerate(ch): add(pad(m, bar + .5, 1500 if up else 750), t, .05, (-.5, .5, -.2, .3)[j])
            add(pad(ba + 12, bar + .5, 400), t, .07)
            for q, z in enumerate((0, 2, 1, 3, 2, 1, 3, 2)):
                if up or hook or q % 2 == 0: add(pluck(ch[z] + 12), t + q * beat / 2, .10 if up else .075, .45 * (-1) ** q)
            if up or hook:
                for q in ((0, 1.5, 2.5) if up else (0, 2)): x = tt(beat * .9); add(np.tanh(1.5 * np.sin(2 * np.pi * hz(ba) * x)) * env(len(x), .01, .12), t + q * beat, .16)
                for q in (0, 2): add(thud(.32, 48, 9, 28, 11), t + q * beat, .42 if up else .3)
                for q in (1, 3): add(noise(.16, 1200, 6000, 26), t + q * beat, .10 if up else .05)
                if up:
                    for q in range(8): add(noise(.05, 7000, 14000, 70), t + q * beat / 2, .07 if q % 2 else .04, .3)
            else: add(thud(.32, 48, 9, 28, 11), t, .25)
            k += 1
        ir = rng.standard_normal((2, int(1.1 * SR))) * np.exp(-tt(1.1) * 5); ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
        mus = A[:, :N] + .22 * np.stack([sg.fftconvolve(A[c, :N], ir[c])[:N] for c in (0, 1)])
    mus = mus * duck; pk = np.abs(mus).max()
    if pk > 0: mus *= (.5 if not own else .35) / pk
    fo = int(1.3 * SR); mus[:, -fo:] *= np.linspace(1, 0, fo) ** 1.3; save("music.wav", mus)

    A[:] = 0
    def whoosh(s=.55):
        n = int(s * SR); t = np.linspace(0, 1, n); x = rng.standard_normal(n); y = np.zeros(n)
        for i in range(6):
            fc = 400 * 12 ** ((i + .5) / 6); b, a = sg.butter(2, [fc * .7 / (SR / 2), fc * 1.4 / (SR / 2)], "band"); y += sg.lfilter(b, a, x) * np.exp(-((t - (.15 + .12 * i)) / .13) ** 2)
        return y * np.sin(np.pi * t) ** 1.2
    def pop(f): t = tt(.12); return np.sin(2 * np.pi * f * (t + .5 * t * np.exp(-t * 30))) * np.exp(-t * 38) * np.minimum(1, t / .002)
    for i, sc in enumerate(scenes):
        if i: add(whoosh(), sc["from"] - .28, .5 if sc["bg"] != scenes[i - 1]["bg"] else .3)
        for g in sc["graphics"]:
            ty = g["type"]
            if ty == "numbers":
                for j, z in enumerate(g["at"]): add(pop(600 + 90 * j), at(sc, z), .32)
            elif ty == "dots":
                for j in range(g["n"]): add(noise(.03, 2500, 8000, 150), sc["from"] + .12 + j * .045, .22, -.4 + .8 * j / max(1, g["n"]))
                add(thud(.6, 42, 7, 22, 6), at(sc, g.get("labelAt")), .5)
            elif ty == "gauge" and g.get("at") is not None:
                for j in range(round(g["percent"] / 10)): add(pluck(74 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][j], .6), at(sc, g["at"]) - .05 + j * .11, .16)
                add(thud(.6, 42, 7, 22, 6), at(sc, g["at"]), .5)
            elif ty == "route": add(pop(600), at(sc, g.get("at")), .3); add(pop(760), at(sc, g.get("toAt")), .3)
            elif ty == "lines" and any(l.get("big") for l in g["lines"]): add(thud(.6, 42, 7, 22, 6), at(sc, next(l for l in g["lines"] if l.get("big")).get("at")), .55)
    add(whoosh(), body - .28, .6)
    for j, m in enumerate((74, 78, 81, 86)): add(np.sin(2 * np.pi * hz(m) * tt(1.8)) * np.exp(-tt(1.8) * 3.2), body + .6 + j * .07, .12)
    save("sfx.wav", A[:, :N] * .8)


# ------------------------------------------------------------------ cutout
def size_of(clip):
    """display size after ffmpeg applies the phone's rotation flag"""
    import io
    from PIL import Image
    return Image.open(io.BytesIO(run(["ffmpeg", "-v", "error", "-i", clip, "-frames:v", 1, "-f", "image2pipe", "-c:v", "png", "-"], capture_output=True).stdout)).size


def rvm():
    import onnxruntime as ort
    if not RVM.exists(): die("tools/rvm_mobilenetv3_fp32.onnx is missing. Run Setup.bat again.")
    return ort.InferenceSession(str(RVM), providers=["CPUExecutionProvider"])


def matte(clip, scenes, L):
    """alpha for every source frame the edit uses, in one continuous pass (chunks would flicker at the joins)"""
    import numpy as np
    sw, sh = size_of(clip); k = 704 / min(sw, sh); mw, mh = round(sw * k / 4) * 4, round(sh * k / 4) * 4
    cl = [c for s in scenes for c in s["clips"]]; first = max(0, min(c["src"] for c in cl) - 30); last = max(c["src"] + c["n"] for c in cl)
    f = L / "alpha.raw"; key = L / "alpha.json"; meta = dict(clip=clip.name, size=clip.stat().st_size, first=first, last=last, w=mw, h=mh)
    if f.exists() and key.exists() and json.loads(key.read_text()) == meta: print("cutout: cached")
    else:
        key.unlink(missing_ok=True); s = rvm(); rec = [np.zeros((1, 1, 1, 1), np.float32)] * 4; ds = np.array([min(1, 281 / 704)], np.float32); n = 0; total = last - first
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(clip), "-vf", f"fps={FPS},trim=start_frame={first}:end_frame={last},setpts=PTS-STARTPTS,scale={mw}:{mh}:flags=lanczos", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        with open(f, "wb") as o:
            while len(buf := p.stdout.read(mw * mh * 3)) == mw * mh * 3:
                x = np.frombuffer(buf, np.uint8).reshape(mh, mw, 3).transpose(2, 0, 1)[None].astype(np.float32) / 255
                _, a, *rec = s.run(None, dict(src=x, r1i=rec[0], r2i=rec[1], r3i=rec[2], r4i=rec[3], downsample_ratio=ds))
                o.write((a[0, 0] * 255).round().astype(np.uint8).tobytes()); n += 1
                if n % 60 == 0: print(f"cutout: {n}/{total} frames", flush=True)
        if n == 0: die("could not read the clip")
        key.write_text(json.dumps(meta))
    return np.memmap(f, np.uint8, "r").reshape(-1, mh, mw), first, (sw, sh)


def framing(A, first, scenes, size):
    """where the head is, so the crop and zoom fit any clip. Values are pixels on the 1080x1920 canvas at zoom 1."""
    import numpy as np
    sw, sh = size; _, mh, mw = A.shape; tops, cxs = [], []
    for c in (c for s in scenes for c in s["clips"]):
        a = A[min(len(A) - 1, c["src"] - first + c["n"] // 2)] > 128
        rows = np.flatnonzero(a.sum(1) > mw * .04)
        if len(rows):
            y = rows[0]; band = a[y:y + max(4, mh // 12)]; cols = np.flatnonzero(band.any(0)); tops.append(y / mh); cxs.append((cols[0] + cols[-1]) / 2 / mw)
    if not tops: die("no person found in the clip. This builder needs one person facing the camera; use reel.py for other footage.")
    k = max(W / sw, H / sh); vw, vh = round(sw * k / 2) * 2, round(sh * k / 2) * 2
    cx, top = float(np.median(cxs)) * vw, float(np.median(tops)) * vh
    x = int(min(max(0, cx - W / 2), vw - W)) // 2 * 2; y = (vh - H) // 2 // 2 * 2
    return dict(vw=vw, vh=vh, x=x, y=y, headTop=round(top - y), headX=round(cx - x))


def build_layers(clip, scenes, A, first, fr, d):
    """edit.mp4 = the cut footage | person.webm = the cutout (plain on 'wall' scenes, white paper-cut edge on coloured ones)"""
    import numpy as np
    from PIL import Image, ImageFilter
    e = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-crf", "14", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_range", "tv", "-g", "15", str(d / "edit.mp4")], stdin=subprocess.PIPE)
    q = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-colorspace", "bt709", "-crf", "22", "-b:v", "0", "-deadline", "realtime", "-cpu-used", "7", "-row-mt", "1", "-tile-columns", "2", "-threads", "8", "-g", "30", "-auto-alt-ref", "0", str(d / "person.webm")], stdin=subprocess.PIPE)
    vf = (f"scale={fr['vw']}:{fr['vh']}:flags=lanczos,crop={W}:{H}:{fr['x']}:{fr['y']},hqdn3d=1.5:1.5:3:3,unsharp=7:7:0.6:5:5:0,eq=contrast=1.05:saturation=1.08")
    total = sum(c["n"] for s in scenes for c in s["clips"]); n = 0; zero = bytes(W * H * 4)
    for sc in scenes:
        wall = sc["bg"] == "wall"; portrait = any(g["type"] == "portrait" for g in sc["graphics"])
        for c in sc["clips"]:
            p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(clip), "-vf", f"fps={FPS},trim=start_frame={c['src']}:end_frame={c['src'] + c['n']},setpts=PTS-STARTPTS,{vf}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE); last = None
            for k in range(c["n"]):
                buf = p.stdout.read(W * H * 3); last = buf if len(buf) == W * H * 3 else last
                if last is None: die(f"the clip ends before {c['src'] / FPS:.1f}s")
                e.stdin.write(last); n += 1
                if portrait: q.stdin.write(zero)
                else:
                    a = Image.fromarray(np.asarray(A[min(len(A) - 1, c["src"] + k - first)])).resize((fr["vw"], fr["vh"]), Image.BICUBIC).crop((fr["x"], fr["y"], fr["x"] + W, fr["y"] + H))
                    rgb = np.frombuffer(last, np.uint8).reshape(H, W, 3); core = np.clip((np.asarray(a.filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255 - .28) / .6, 0, 1)
                    if not wall:
                        soft = a.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(4)).resize((W, H), Image.BICUBIC); m = core[..., None]
                        rgb = (rgb * m + np.float32([255, 252, 247]) * (1 - m)).astype(np.uint8); core = np.maximum(core, np.clip((np.asarray(soft, np.float32) / 255 - .05) / .07, 0, 1))
                    q.stdin.write(np.dstack([rgb, (core * 255).astype(np.uint8)]).tobytes())
                if n % 60 == 0: print(f"layers: {n}/{total} frames", flush=True)
            p.stdout.close(); p.wait()
    for x in (e, q):
        x.stdin.close()
        if x.wait(): die("ffmpeg could not write the layers")


def cut_photo(src, out):
    """cutout with a white edge from a normal photo of one person"""
    import numpy as np
    from PIL import Image, ImageFilter
    im = Image.open(src).convert("RGB"); im.thumbnail((1400, 1800)); im = im.crop((0, 0, im.width // 4 * 4, im.height // 4 * 4)); s = rvm()
    x = np.asarray(im, np.float32).transpose(2, 0, 1)[None] / 255; r = [np.zeros((1, 1, 1, 1), np.float32)] * 4
    for _ in range(6): _, p, *r = s.run(None, dict(src=x, r1i=r[0], r2i=r[1], r3i=r[2], r4i=r[3], downsample_ratio=np.array([.4], np.float32)))
    a = np.clip((p[0, 0] - .45) / .45, 0, 1); rows = np.flatnonzero((a > .5).sum(1) > im.width * .04)
    if not len(rows): die(f"no person found in {src}")
    A = Image.fromarray((a * 255).astype(np.uint8)); edge = np.clip((np.asarray(A.filter(ImageFilter.GaussianBlur(11)), np.float32) / 255 - .05) / .08, 0, 1); c = a[..., None]
    Image.fromarray(np.dstack([np.asarray(im) * c + np.float32([255, 252, 247]) * (1 - c), np.maximum(edge, a) * 255]).astype(np.uint8)).save(out)
    band = np.flatnonzero((a[rows[0]:rows[0] + im.height // 12] > .5).any(0))
    return dict(w=im.width, h=im.height, top=int(rows[0]), cx=int((band[0] + band[-1]) / 2))


# ------------------------------------------------------------------ build / render
def build(a):
    d = folder(a); st, scenes, frames = load_story(d); clip = find_clip(d, st); brand_cfg(a.client)
    for s in scenes:                                   # catch typos before the slow work
        for g in s["graphics"]:
            for v in [g.get("at"), g.get("toAt"), g.get("labelAt")] + [x.get(k) for x in g.get("lines", []) + g.get("items", []) if isinstance(x, dict) for k in ("at", "until")]:
                for z in v if isinstance(v, list) else [v]: at(s, z)
            for x in ([g] if g["type"] == "portrait" else g.get("items", []) if g["type"] == "photos" else []):
                if not (d / x["src"]).exists(): die(f"photo {d / x['src']} not found")
    L = ROOT / ".work" / a.client / a.reel; L.mkdir(parents=True, exist_ok=True)
    if a.force: (L / "alpha.json").unlink(missing_ok=True); (L / "layers.key").unlink(missing_ok=True)
    print(f"{len(scenes)} scenes, {frames / FPS + CTA:.1f}s reel from {clip.name}")
    build_audio(d, clip, st, scenes, frames, L)
    A, first, size = matte(clip, scenes, L); fr = framing(A, first, scenes, size)
    key = hashlib.md5(json.dumps([[s["bg"], s["clips"], [g["type"] == "portrait" for g in s["graphics"]]] for s in scenes] + [fr, clip.name, clip.stat().st_size]).encode()).hexdigest()
    kf = L / "layers.key"
    if kf.exists() and kf.read_text() == key and (d / "person.webm").exists() and (d / "edit.mp4").exists(): print("layers: cached")
    else: kf.unlink(missing_ok=True); build_layers(clip, scenes, A, first, fr, d); kf.write_text(key)
    for s in scenes:
        for g in s["graphics"]:
            if g["type"] == "portrait":
                out = Path(g["src"]).with_suffix(".cut.png"); g["cut"] = {**cut_photo(d / g["src"], d / out), "src": out.as_posix()}
    proj = ROOT / "Remotion" / "src" / "projects" / a.client; proj.mkdir(parents=True, exist_ok=True)
    data = dict(brand=a.client, frames=frames, cta=CTA, head=dict(top=fr["headTop"], x=fr["headX"]), tag=st.get("tag"), end=st.get("end") or {}, cover=st.get("cover", 1.0),
                scenes=[{k: v for k, v in s.items() if k != "clips"} for s in scenes])
    (proj / f"_{a.reel}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    tsx = proj / f"{a.reel}.tsx"
    if not tsx.exists(): tsx.write_text(f'// Made by testimonial.py. Edit Raw/{a.client}/{a.reel}/story.json, not this file.\nimport {{ testimonialReel, type Story }} from "../../templates/testimonial";\nimport story from "./_{a.reel}.json";\n\nexport default testimonialReel(story as unknown as Story);\n', encoding="utf-8")
    print(f"\nready. Next: testimonial.py render {a.client} {a.reel}")


def render(a):
    d = folder(a); st = load_story(d)[0]
    cmd = ["node", "scripts/make.mjs", a.client, a.reel, f"--cover={st.get('cover', 1.0)}"] + (["--draft"] if a.draft else []) + (["--no-music"] if a.no_music else [])
    sys.exit(subprocess.run(cmd, cwd=ROOT / "Remotion").returncode)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("step", choices=["transcribe", "build", "render"]); ap.add_argument("client"); ap.add_argument("reel")
    ap.add_argument("--language", help="en, hi, gu ... (set it: auto-detect often mixes up Gujarati and Hindi)"); ap.add_argument("--model", help="small | medium | large-v3")
    ap.add_argument("--force", action="store_true"); ap.add_argument("--draft", action="store_true"); ap.add_argument("--no-music", action="store_true")
    a = ap.parse_args()
    if not all(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]*", x) for x in (a.client, a.reel)): die("use only letters, numbers and - in client and reel names")
    {"transcribe": transcribe, "build": build, "render": render}[a.step](a)
