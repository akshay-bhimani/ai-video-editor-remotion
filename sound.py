"""Original music beds and sound effects, made with maths. Nothing is sampled, so there is nothing to license."""
import numpy as np
from scipy import signal as sg

SR = 48000
BPM = dict(upbeat=116, funny=108, calm=78, tech=122, cinematic=72, hype=140)
SFX = ("whoosh", "pop", "ding", "boom", "buzz", "boing", "riser", "tick", "sad", "tada", "click")
_rng = np.random.default_rng(7)

def tt(s): return np.arange(int(s * SR)) / SR
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def _band(x, lo, hi):
    b, a = sg.butter(2, [lo / (SR / 2), hi / (SR / 2)], "band"); return sg.lfilter(b, a, x)
def _low(x, c):
    b, a = sg.butter(2, c / (SR / 2)); return sg.lfilter(b, a, x)
def _env(n, u, w):
    e = np.ones(n); u, w = max(1, min(n // 2, int(u * SR))), max(1, min(n // 2, int(w * SR))); e[:u] = np.linspace(0, 1, u); e[-w:] *= np.linspace(1, 0, w); return e
def noise(s, lo, hi, dec): t = tt(s); return _band(_rng.standard_normal(len(t)), lo, hi) * np.exp(-t * dec)
def kick(s=.32, f=48): t = tt(s); return np.sin(2 * np.pi * (f * t + 9 * (1 - np.exp(-t * 28)))) * np.exp(-t * 11)
def pad(m, s, cut):
    t = tt(s); return _low(sum(sg.sawtooth(2 * np.pi * hz(m) * (1 + q) * t + _rng.random() * 6) for q in (-.004, 0, .0045)) / 3, cut) * _env(len(t), .3, .5)
def pluck(m, s=.9, dec=4.5):
    t = tt(s); f = hz(m); return np.sin(2 * np.pi * f * t + 1.5 * np.exp(-t * 9) * np.sin(4 * np.pi * f * t)) * np.exp(-t * dec) * np.minimum(1, t / .004)
def xylo(m, s=.5): t = tt(s); f = hz(m); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 3.9 * t) * np.exp(-t * 25)) * np.exp(-t * 10)
def bass(m, s): t = tt(s); return np.tanh(1.5 * np.sin(2 * np.pi * hz(m) * t)) * _env(len(t), .008, .08)
def sub(m, s): t = tt(s); return np.tanh(2 * np.sin(2 * np.pi * (hz(m) * t + 2.5 * (1 - np.exp(-t * 20))))) * np.exp(-t * 2.2) * _env(len(t), .004, .1)


def compose(mood, total):
    """stereo bed of `total` seconds at BPM[mood]"""
    N = int(total * SR); A = np.zeros((2, N + SR * 6)); beat = 60 / BPM[mood]; bar = 4 * beat
    def add(x, t, g, pan=0.0):
        i = int(t * SR)
        if 0 <= i < N: A[0, i:i + len(x)] += x * g * np.sqrt((1 - pan) / 2); A[1, i:i + len(x)] += x * g * np.sqrt((1 + pan) / 2)
    major = [(36, [60, 64, 67, 72]), (43, [59, 62, 67, 71]), (45, [60, 64, 69, 72]), (41, [60, 65, 69, 72])]
    minor = [(45, [57, 60, 64, 69]), (41, [57, 60, 65, 69]), (36, [55, 60, 64, 67]), (43, [55, 59, 62, 67])]
    low = [(38, [57, 62, 65, 69]), (34, [58, 62, 65, 70]), (41, [57, 60, 65, 69]), (36, [55, 60, 64, 67])]
    prog = dict(upbeat=major, funny=major, calm=major, tech=minor, cinematic=low, hype=low)[mood]
    for k in range(int(total / bar) + 1):
        t = k * bar; ba, ch = prog[k % 4]; full = k > 0 or total < 2 * bar
        if mood == "upbeat":
            for j, m in enumerate(ch): add(pad(m, bar + .3, 1500), t, .035, (-.5, .5, -.2, .3)[j])
            for q, z in enumerate((0, 2, 3, 2, 1, 2, 3, 1)): add(pluck(ch[z] + 12), t + q * beat / 2, .1, .4 * (-1) ** q)
            for q in range(4): add(kick(), t + q * beat, .42); add(noise(.05, 7000, 14000, 70), t + (q + .5) * beat, .09, .3)
            for q in (1, 3): add(noise(.18, 1200, 6500, 24), t + q * beat, .16)
            for q in (0, 1.5, 2, 3.5): add(bass(ba, beat * .45), t + q * beat, .17)
        elif mood == "funny":
            for q in range(4): add(pluck((ba if q % 2 == 0 else ba + 7) + 0, .35, 11), t + q * beat, .34); [add(pluck(m, .2, 18), t + (q + .5) * beat, .07) for m in ch[:3]]
            tune = ((0, 0), (.5, 1), (1, 2), (1.75, 1), (2, 3), (3, 2)) if k % 2 == 0 else ((0, 3), (.75, 2), (1, 1), (2, 0), (2.5, 1), (3, 0))
            for q, z in tune: add(xylo(ch[z] + 12), t + q * beat, .14, .25)
            for q in (.5, 1.5, 2.5, 3.5): add(noise(.04, 1500, 3500, 120), t + q * beat, .2, -.3)
            add(kick(.25), t, .25); add(kick(.25), t + 2 * beat, .25)
        elif mood == "calm":
            for j, m in enumerate(ch): add(pad(m, bar + .5, 700), t, .06, (-.5, .5, -.2, .3)[j])
            add(pad(ba + 12, bar + .5, 350), t, .07)
            for q, z in ((0, 0), (1, 2), (2, 3), (3, 1)): add(pluck(ch[z] + 12, 1.6, 2.6), t + q * beat, .09, .4 * (-1) ** q)
        elif mood == "tech":
            for j, m in enumerate(ch): add(pad(m, bar + .2, 1100), t, .04, (-.5, .5, -.2, .3)[j])
            for q in range(16): add(pluck(ch[(q * 3) % 4] + 12 * (q % 2), .25, 14), t + q * beat / 4, .08, .5 * (-1) ** q)
            for q in range(8): add(bass(ba, beat * .22), t + (q + .5) * beat / 2 if q % 2 else t + q * beat / 2, .13)
            if full:
                for q in range(4): add(kick(), t + q * beat, .45); add(noise(.05, 7000, 14000, 60), t + (q + .5) * beat, .11)
        elif mood == "cinematic":
            for j, m in enumerate(ch): add(pad(m, bar + .6, 500 + 250 * min(k, 6)), t, .06, (-.5, .5, -.2, .3)[j])
            add(pad(ba, bar + .6, 260), t, .16); add(kick(.9, 38), t, .55)
            if full:
                for q in (0, .5, 1, 1.5, 2, 2.5, 3, 3.5): add(pluck(ch[0] + (12 if q % 1 else 0), .3, 12), t + q * beat, .07)
        else:   # hype: half-time drums, sliding sub bass, hi-hat rolls
            for q in (0, 1.5, 2.5): add(sub(ba - 5, beat * 1.3), t + q * beat, .34); add(kick(), t + q * beat, .4)
            add(noise(.22, 900, 7000, 18), t + 2 * beat, .3)
            for q in range(8): add(noise(.04, 7500, 15000, 80), t + q * beat / 2, .11)
            for q in range(6): add(noise(.03, 7500, 15000, 90), t + 3 * beat + q * beat / 6, .09, .3)
            for q, z in ((0, 0), (.75, 2), (1.5, 3), (2.75, 1)): add(pluck(ch[z] + 12, .7, 6), t + q * beat, .1, -.2)
    ir = _rng.standard_normal((2, SR)) * np.exp(-tt(1) * 6); ir /= np.sqrt((ir ** 2).sum(1, keepdims=True)); wet = .25 if mood in ("calm", "cinematic") else .1
    A = A[:, :N]; return A + wet * np.stack([sg.fftconvolve(A[c], ir[c])[:N] for c in (0, 1)])


def effect(name):
    if name == "whoosh":
        n = int(.5 * SR); t = np.linspace(0, 1, n); x = _rng.standard_normal(n)
        y = sum(_band(x, 400 * 12 ** ((i + .5) / 6) * .7, 400 * 12 ** ((i + .5) / 6) * 1.4) * np.exp(-((t - (.15 + .12 * i)) / .13) ** 2) for i in range(6)) * np.sin(np.pi * t) ** 1.2
    elif name == "pop": t = tt(.12); y = np.sin(2 * np.pi * 620 * (t + .5 * t * np.exp(-t * 30))) * np.exp(-t * 38)
    elif name == "tick": y = noise(.04, 2500, 8000, 140)
    elif name == "click": y = noise(.03, 1200, 5000, 180)
    elif name == "ding": t = tt(1.2); y = (np.sin(2 * np.pi * 1318.5 * t) + .5 * np.sin(2 * np.pi * 2637 * t)) * np.exp(-t * 5)
    elif name == "boom": t = tt(.8); y = np.sin(2 * np.pi * (40 * t + 7 * (1 - np.exp(-t * 22)))) * np.exp(-t * 5)
    elif name == "buzz": t = tt(.55); y = _low(np.sign(np.sin(2 * np.pi * 110 * t)) + np.sign(np.sin(2 * np.pi * 116.5 * t)), 1600) * _env(len(t), .01, .06)
    elif name == "boing": t = tt(.7); y = np.sin(2 * np.pi * np.cumsum(190 + 130 * t / .7 + 70 * np.sin(2 * np.pi * 11 * t) * np.exp(-t * 3)) / SR) * np.exp(-t * 5)
    elif name == "riser": t = tt(1.2); y = np.sin(2 * np.pi * np.cumsum(180 * 5 ** (t / 1.2)) / SR) * (t / 1.2) ** 2 * .5 + _band(_rng.standard_normal(len(t)), 1500, 9000) * (t / 1.2) ** 2.5
    elif name == "sad":
        y = np.zeros(int(2.4 * SR))
        for i, (m, s) in enumerate(((58, .4), (57, .4), (56, .4), (55, 1.1))):
            t = tt(s); v = _low(sg.sawtooth(2 * np.pi * np.cumsum(hz(m) * (1 + .018 * np.sin(2 * np.pi * 6 * t) * (i == 3))) / SR), 1100) * _env(len(t), .03, .12); a = int(i * .43 * SR); y[a:a + len(v)] += v
    elif name == "tada":
        y = np.zeros(int(1.6 * SR))
        for a, s, ms in ((0, .14, (60, 64, 67)), (.17, 1.2, (60, 64, 67, 72))):
            for m in ms: v = _low(sg.sawtooth(2 * np.pi * hz(m) * tt(s)), 3000) * _env(int(s * SR), .01, s * .6); y[int(a * SR):int(a * SR) + len(v)] += v
    else: raise ValueError(f"unknown sound '{name}'. Use: {', '.join(SFX)}")
    f = min(len(y), 96); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y / np.abs(y).max()
