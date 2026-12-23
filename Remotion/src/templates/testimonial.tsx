import React from "react";
import {
  AbsoluteFill, Audio, Easing, Img, OffthreadVideo, SafeZoneGuide, Sequence, defineReel, f, fontFamily, interpolate, spring, staticFile, INDIC, em, mix, useType,
  textOn, useBrand, useCurrentFrame, useFile, type ReelDef, type ReelProps,
} from "../kit";

/**
 * Testimonial reel: words and graphics live BEHIND the speaker, captions sit in front on the chest.
 * Data comes from Raw/<client>/<reel>/story.json through testimonial.py (see TESTIMONIAL.md).
 */
type Tone = "primary" | "dark" | "light";
type Word = { w: string; t: number; e: number };
type LineSpec = { text: string; at?: number; until?: number; color?: Tone; outline?: boolean; big?: boolean };
type Graphic =
  | { type: "lines"; lines: LineSpec[] }
  | { type: "numbers"; items: string[]; at: number[]; label?: string; labelAt?: number }
  | { type: "dots"; n: number; label?: string; labelAt?: number }
  | { type: "gauge"; percent: number; at?: number; filled?: boolean; label?: string; labelAt?: number }
  | { type: "route"; from: string; to: string; at?: number; toAt?: number }
  | { type: "photos"; items: { src: string; at?: number }[] }
  | { type: "portrait"; src: string; title: string; name?: string; sub?: string; at?: number; cut: { src: string; w: number; h: number; top: number; cx: number } }
  | { type: "rings" }
  | { type: "quote" };
type Scene = { bg: "wall" | "primary" | "dark" | "cream"; zoom?: [number, number]; from: number; to: number; words: Word[]; graphics: Graphic[] };
export type Story = {
  brand: string; frames: number; cta: number; cover: number; title?: string;
  head: { top: number; x: number };
  tag?: { text: string; from: number; to: number };
  end: { line1?: string; line2?: string; rating?: string; note?: string; button?: string };
  scenes: Scene[];
};

const LIGHT = "#FFFCF7";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const usePalette = () => {
  const { colors: c } = useBrand();
  const cream = mix(c.primary, "#FFFFFF", 0.91);
  return { primary: c.primary, dark: c.dark, light: LIGHT, cream, ink: mix(c.dark, "#000000", 0.35), pop: mix(c.primary, "#FFFFFF", 0.25) };
};
const useT = () => useCurrentFrame() / 30;
const pop = (now: number, t: number, damping = 15, stiffness = 190) => spring({ frame: Math.round((now - t) * 30), fps: 30, config: { damping, stiffness, mass: 0.7 } });
const at = (s: Scene, i?: number) => (i == null ? s.from : s.words[i].t);

const fit = (t: string, max: number, width = 960) => Math.min(max, width / Math.max(0.6, em(t)));

const Big: React.FC<{ t: number; text: string; y: number; size: number; color: string; outline?: boolean; until?: number; dx?: number }> = ({ t, text, y, size, color, outline, until, dx = 0 }) => {
  const { sans } = useType(text);
  const now = useT();
  if (now < t - 0.02 || (until != null && now >= until)) return null;
  const k = pop(now, t), indic = INDIC.test(text), lh = indic ? 1.45 : 1.02;
  return (
    <div style={{ position: "absolute", left: -200, right: -200, top: y, height: size * lh, textAlign: "center", overflow: "hidden" }}>
      <div style={{
        fontFamily: sans, fontWeight: 800, fontSize: size, lineHeight: lh, letterSpacing: indic ? 0 : "-0.045em", whiteSpace: "nowrap",
        color: outline ? "transparent" : color, WebkitTextStroke: outline ? `5px ${color}` : undefined,
        transform: `translate(${dx}px, ${(1 - k) * size * lh}px) rotate(${(1 - k) * 4}deg)`,
      }}>{text}</div>
    </div>
  );
};

// ------------------------------------------------------------------ graphics behind the speaker (they use reel time)
const Lines: React.FC<{ s: Scene; lines: LineSpec[] }> = ({ s, lines }) => {
  const pal = usePalette();
  // lines that replace each other (until) share the space from the top again
  let y = 222;
  return (
    <>
      {lines.map((l, i) => {
        const prev = lines[i - 1];
        if (prev?.until != null && (l.at ?? 0) >= prev.until) y = 222;
        const size = fit(l.text, l.big ? 460 : 340);
        const top = y;
        y += size * (INDIC.test(l.text) ? 1.25 : 0.84);
        const auto: Tone = s.bg === "wall" || s.bg === "cream" ? (i % 2 ? "primary" : "dark") : s.bg === "dark" ? (i % 2 ? "primary" : "light") : i % 2 ? "dark" : "light";
        return <Big key={i} t={s.from === 0 && l.at == null ? -1 : at(s, l.at)} until={l.until == null ? undefined : at(s, l.until)} text={l.text} y={top} size={size} outline={l.outline} color={pal[l.color ?? auto]} />;
      })}
    </>
  );
};

const Dots: React.FC<{ s: Scene; g: Extract<Graphic, { type: "dots" }> }> = ({ s, g }) => {
  const now = useT();
  const pal = usePalette();
  const onLight = s.bg === "wall" || s.bg === "cream";
  const cols = Math.min(10, g.n), rows = Math.ceil(g.n / cols);
  return (
    <>
      {Array.from({ length: g.n }, (_, i) => {
        const r = Math.floor(i / cols), c = i % cols, n = r === rows - 1 ? g.n - r * cols : cols;
        const k = spring({ frame: Math.round((now - s.from - 0.12 - i * 0.045) * 30), fps: 30, config: { damping: 12, stiffness: 240, mass: 0.5 } });
        return <div key={i} style={{ position: "absolute", left: 540 + (c - (n - 1) / 2) * 84 - 31, top: 235 + r * 84, width: 62, height: 62, borderRadius: 31, background: onLight ? pal.primary : LIGHT, transform: `scale(${Math.max(0, k)})` }} />;
      })}
      {g.label && <Big t={at(s, g.labelAt)} text={g.label} y={245 + rows * 84} size={fit(g.label, 280, 980)} color={s.bg === "dark" ? pal.primary : pal.dark} />}
    </>
  );
};

/** ten vertebrae over the head: the result fills them, the rest stays open. Never show more than the patient said. */
const Gauge: React.FC<{ s: Scene; g: Extract<Graphic, { type: "gauge" }> }> = ({ s, g }) => {
  const now = useT();
  const { sans } = useType(g.label);
  const pal = usePalette();
  const t0 = g.filled ? -9 : at(s, g.at);
  const t1 = g.labelAt == null && !g.label ? Infinity : at(s, g.labelAt);
  const lit = g.percent / 10;
  const intro = g.filled ? 1 : pop(now, s.from);
  const num = Math.round(interpolate(now, [t0 - 0.1, t0 + 0.55], [0, g.percent], { ...clamp, easing: Easing.out(Easing.quad) }));
  const text = now >= t1 ? g.label! : now >= t0 - 0.1 && !(g.filled && g.label) ? `${num}%` : "";
  const line = s.bg === "dark" || s.bg === "primary" ? LIGHT : pal.dark, fill = s.bg === "primary" ? LIGHT : pal.primary;
  return (
    <>
      <svg width={1080} height={1920} style={{ position: "absolute" }}>
        {Array.from({ length: 10 }, (_, i) => {
          const a = Math.PI * (1.04 - (i / 9) * 1.08), r = 27 + 15 * Math.sin((i / 9) * Math.PI), part = Math.max(0, Math.min(1, lit - i));
          const on = part ? part * spring({ frame: Math.round((now - (t0 - 0.05 + i * 0.11)) * 30), fps: 30, config: { damping: 9, stiffness: 200, mass: 0.6 } }) : 0;
          const wait = part < 1 && now > t1;
          return (
            <g key={i} transform={`translate(${540 + Math.cos(a) * 425} ${960 - Math.sin(a) * 440}) scale(${intro})`}>
              <circle r={r} fill="none" stroke={wait ? fill : line} strokeOpacity={wait ? 1 : 0.35} strokeWidth={5} strokeDasharray={part < 1 ? "9 9" : undefined} />
              <circle r={r * Math.max(0, on || (wait ? 0.22 + 0.22 * Math.sin((now - t1) * 7 - i * 0.7) : 0))} fill={fill} fillOpacity={on ? 1 : 0.5} />
            </g>
          );
        })}
      </svg>
      <div style={{ position: "absolute", top: 215, left: 0, right: 0, textAlign: "center", fontFamily: sans, fontWeight: 800, letterSpacing: INDIC.test(text) ? 0 : "-0.05em", lineHeight: 1, whiteSpace: "nowrap", color: now >= t1 ? line : fill, fontSize: fit(text || "0", 200) }}>{text}</div>
    </>
  );
};

const Route: React.FC<{ s: Scene; g: Extract<Graphic, { type: "route" }> }> = ({ s, g }) => {
  const now = useT();
  const { sans } = useType(g.from + g.to);
  const pal = usePalette();
  const t0 = at(s, g.at), t1 = at(s, g.toAt);
  if (now < t0 - 0.05) return null;
  const a = pop(now, t0), b = pop(now, t1);
  const go = interpolate(now, [Math.min(t0 + 0.3, t1 - 0.1), t1 + 0.35], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const q = (u: number) => [(1 - u) ** 2 * 200 + 2 * (1 - u) * u * 540 + u * u * 840, (1 - u) ** 2 * 540 + 2 * (1 - u) * u * 280 + u * u * 540];
  const pin = (x: number, k: number, label: string, col: string) => (
    <div style={{ position: "absolute", left: x - 220, top: 565, width: 440, textAlign: "center", transform: `scale(${k})`, transformOrigin: "50% 0" }}>
      <span style={{ display: "inline-block", background: col, color: textOn(col), fontFamily: sans, fontWeight: 800, fontSize: 40, padding: "10px 26px", borderRadius: 99, whiteSpace: "nowrap" }}>{label}</span>
    </div>
  );
  return (
    <>
      <svg width={1080} height={1920} style={{ position: "absolute" }}>
        {Array.from({ length: 27 }, (_, i) => { const [x, y] = q(i / 26), on = i / 26 <= go; return <circle key={i} cx={x} cy={y} r={on ? 8 : 5} fill={on ? pal.primary : pal.dark} fillOpacity={on ? 1 : 0.25} />; })}
        <circle cx={200} cy={540} r={20 * a} fill={pal.dark} /><circle cx={840} cy={540} r={20 * b} fill={pal.primary} />
      </svg>
      {pin(200, a, g.from, pal.dark)}{pin(840, b, g.to, pal.primary)}
    </>
  );
};

const SPOTS = [[60, 235, 560, 390, -7, -1], [500, 330, 540, 390, 6, 1], [210, 225, 640, 420, -2, -1]] as const;
const Photos: React.FC<{ s: Scene; g: Extract<Graphic, { type: "photos" }> }> = ({ s, g }) => {
  const now = useT();
  const file = useFile();
  return (
    <>
      {g.items.slice(0, 3).map((p, i) => {
        const [x, y, w, h, r, dir] = SPOTS[i], t = at(s, p.at), k = pop(now, t, 17, 120);
        return (
          <div key={i} style={{ position: "absolute", left: x, top: y, width: w, height: h, background: LIGHT, padding: 14, borderRadius: 18, boxShadow: "0 18px 40px rgba(20,14,36,.28)", transform: `translate(${(1 - k) * dir * 1100}px, ${-Math.max(0, now - t) * 5}px) rotate(${r * k + (1 - k) * dir * 22}deg)` }}>
            <Img src={file(p.src)} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 8 }} />
          </div>
        );
      })}
    </>
  );
};

const Rings: React.FC<{ s: Scene; y: number }> = ({ s, y }) => {
  const now = useT() - s.from;
  const { primary } = usePalette();
  return (
    <svg width={1080} height={1920} style={{ position: "absolute" }}>
      {[0, 1, 2, 3].map((i) => { const u = (now * 0.9 + i / 4) % 1; return <circle key={i} cx={540} cy={y} r={240 + u * 460} fill="none" stroke={primary} strokeWidth={26 * (1 - u) + 3} opacity={(1 - u) * 0.75} />; })}
    </svg>
  );
};

const Portrait: React.FC<{ s: Scene; g: Extract<Graphic, { type: "portrait" }> }> = ({ s, g }) => {
  const now = useT();
  const file = useFile();
  const pal = usePalette();
  const { sans, serif } = useType((g.name ?? "") + (g.sub ?? "") + g.title);
  const k = pop(now, s.from + 0.1, 15, 130), c = pop(now, at(s, g.at), 15, 170);
  const z = interpolate(now, [s.from, s.to], [1, 1.05], clamp);
  const sc = Math.max(1080 / g.cut.w, (1920 - 400) / (g.cut.h - g.cut.top)); // head just under the title, bottom edge below the frame
  const onDark = s.bg === "dark" || s.bg === "primary", card = s.bg === "dark" ? pal.primary : pal.dark;
  return (
    <>
      <Big t={s.from + 0.05} text={g.title} y={235} size={fit(g.title, 260)} color={onDark ? LIGHT : pal.dark} />
      <Img src={file(g.cut.src)} style={{ position: "absolute", left: 540 - g.cut.cx * sc, top: 400 - g.cut.top * sc, width: g.cut.w * sc, transform: `translateY(${(1 - k) * 1600}px) scale(${z})`, transformOrigin: "50% 60%", filter: "drop-shadow(0 14px 24px rgba(20,8,36,.35))" }} />
      {g.name && (
        <div style={{ position: "absolute", left: 70, top: 1070, transform: `translateX(${(1 - c) * -900}px) rotate(-3deg)`, background: card, color: textOn(card), borderRadius: 20, padding: "18px 32px" }}>
          <div style={{ fontFamily: serif, fontStyle: INDIC.test(g.name) ? "normal" : "italic", fontSize: 62, lineHeight: 1.15 }}>{g.name}</div>
          {g.sub && <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 32, marginTop: 4 }}>{g.sub}</div>}
        </div>
      )}
    </>
  );
};

const Quote: React.FC<{ s: Scene }> = ({ s }) => {
  const { serif } = useType();
  const { primary } = usePalette();
  return <div style={{ position: "absolute", top: 170, left: 0, right: 0, textAlign: "center", fontFamily: serif, fontSize: 1000, lineHeight: 1, color: primary, transform: `scale(${pop(useT(), s.from)})`, transformOrigin: "50% 25%" }}>”</div>;
};

const GraphicView: React.FC<{ s: Scene; g: Graphic; faceY: number }> = ({ s, g, faceY }) => {
  const pal = usePalette();
  switch (g.type) {
    case "lines": return <Lines s={s} lines={g.lines} />;
    case "dots": return <Dots s={s} g={g} />;
    case "gauge": return <Gauge s={s} g={g} />;
    case "route": return <Route s={s} g={g} />;
    case "photos": return <Photos s={s} g={g} />;
    case "portrait": return <Portrait s={s} g={g} />;
    case "rings": return <Rings s={s} y={faceY} />;
    case "quote": return <Quote s={s} />;
    case "numbers": {
      const base = s.bg === "wall" || s.bg === "cream" ? pal.dark : LIGHT, hot = s.bg === "primary" ? pal.dark : pal.primary, n = g.items.length;
      return (
        <>
          {g.items.map((x, i) => <Big key={i} t={at(s, g.at[i])} text={x} y={225} size={Math.min(330, 900 / n / Math.max(0.6, em(x)))} dx={(i - (n - 1) / 2) * (1050 / n)} color={i === n - 1 ? hot : base} />)}
          {g.label && <Big t={at(s, g.labelAt)} text={g.label} y={545} size={fit(g.label, 300)} color={base} />}
        </>
      );
    }
  }
};

// ------------------------------------------------------------------ scene
const Pattern: React.FC<{ color: string }> = ({ color }) => (
  <AbsoluteFill style={{ backgroundImage: `radial-gradient(${color} 3.2px, transparent 3.6px)`, backgroundSize: "34px 34px", opacity: 0.16, maskImage: "linear-gradient(200deg, black 0%, transparent 55%)", WebkitMaskImage: "linear-gradient(200deg, black 0%, transparent 55%)" }} />
);

const SceneView: React.FC<{ s: Scene; prev?: Scene; head: Story["head"] }> = ({ s, prev, head }) => {
  const file = useFile();
  const pal = usePalette();
  const fr = useCurrentFrame();
  const n = f(s.to) - f(s.from);
  const wall = s.bg === "wall", portrait = s.graphics.some((g) => g.type === "portrait");
  const punch = prev ? interpolate(fr, [0, 8], [0.07, 0], { ...clamp, easing: Easing.out(Easing.cubic) }) : 0;
  const z = interpolate(fr, [0, n], s.zoom ?? [1.18, 1.24]) + punch;
  // keep the top of the head at the same height in every scene, whatever the clip's framing
  const goal = wall ? 588 : 690;
  let ty = Math.max(1920 - 1920 * z, goal - head.top * z);
  if (wall && ty > 0 && ty < 70) ty = 0;
  const tx = Math.min(0, Math.max(1080 - 1080 * z, 540 - head.x * z));
  const cam: React.CSSProperties = { position: "absolute", left: 0, top: 0, width: 1080, height: 1920, transform: `translate(${tx}px, ${ty}px) scale(${z})`, transformOrigin: "0 0" };
  const r = interpolate(fr, [0, 9], [0, 1500], { ...clamp, easing: Easing.in(Easing.quad) });
  const paint = (bg: Scene["bg"], clip?: string) => <AbsoluteFill style={{ background: pal[bg as "primary"], clipPath: clip }}><Pattern color={bg === "cream" ? pal.dark : LIGHT} /></AbsoluteFill>;
  const was = prev?.bg ?? "wall";
  const shift = f(s.from);
  return (
    <AbsoluteFill style={{ background: "linear-gradient(100deg, #D9D7D0, #E9E6DD 45%, #DEDBD3)" }}>
      {wall && ty > 0 && <OffthreadVideo src={file("edit.mp4")} startFrom={shift} muted style={{ position: "absolute", left: 0, top: -300, width: 1080, height: 1920, filter: "blur(60px)", transform: "scale(1.4)" }} />}
      {wall && <OffthreadVideo src={file("edit.mp4")} startFrom={shift} muted style={{ ...cam, ...(ty > 0 ? { maskImage: "linear-gradient(180deg, transparent 0, black 160px)", WebkitMaskImage: "linear-gradient(180deg, transparent 0, black 160px)" } : {}) }} />}
      {wall && <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(255,250,244,.6), rgba(255,250,244,.18) 45%, transparent 60%)" }} />}
      {!wall && was !== "wall" && was !== s.bg && fr < 10 && paint(was)}
      {!wall && paint(s.bg, !prev || was === s.bg ? undefined : `circle(${r}px at 50% 44%)`)}
      {wall && was !== "wall" && fr < 10 && paint(was, `circle(${1500 - r}px at 50% 44%)`)}
      <Sequence from={-shift} layout="none">{s.graphics.map((g, i) => <GraphicView key={i} s={s} g={g} faceY={goal + 170} />)}</Sequence>
      {!portrait && <OffthreadVideo transparent src={file("person.webm")} startFrom={shift} muted style={{ ...cam, filter: wall ? "drop-shadow(0 6px 26px rgba(20,14,36,.28))" : "drop-shadow(0 14px 22px rgba(20,8,36,.35))" }} />}
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ captions
/** pages of up to 7 words, never across two scenes; *word* in story.json = accent */
const paginate = (scenes: Scene[]) =>
  scenes.flatMap((s) => {
    const pages: { words: Word[]; from: number; to: number }[] = [];
    let cur: Word[] = [];
    s.words.forEach((w, i) => {
      cur.push(w);
      const left = s.words.length - i - 1;
      if ((cur.length >= 7 && left > 1) || (cur.length >= 4 && left > 1 && /[.?!।]\*?$/.test(w.w)) || left === 0) { pages.push({ words: cur, from: cur[0].t, to: 0 }); cur = []; }
    });
    pages.forEach((p, i) => { p.from = i ? p.from : s.from; p.to = i + 1 < pages.length ? pages[i + 1].words[0].t : s.to; });
    return pages;
  });
const Caps: React.FC<{ scenes: Scene[] }> = ({ scenes }) => {
  const now = useT();
  const pal = usePalette();
  const pages = React.useMemo(() => paginate(scenes), [scenes]);
  const { sans, serif } = useType(scenes.flatMap((s) => s.words.map((w) => w.w)).join(""));
  const p = pages.find((x) => now >= x.from - 0.001 && now < x.to);
  return (
    <>
      <AbsoluteFill style={{ background: `linear-gradient(180deg, transparent 60%, ${pal.ink}6B 72%, ${pal.ink}B8 100%)` }} />
      {p && <div style={{ position: "absolute", left: 60, width: 960, top: 1200, height: 380, background: `radial-gradient(closest-side, ${pal.ink}C7, ${pal.ink}99 55%, transparent)` }} />}
      {p && (
        <div style={{ position: "absolute", left: 120, width: 840, top: 1250, height: 280, display: "flex", flexWrap: "wrap", justifyContent: "center", alignContent: "center", columnGap: 20 }}>
          {p.words.map((w, i) => {
            const key = /^\*.+\*$/.test(w.w), text = key ? w.w.slice(1, -1) : w.w, indic = INDIC.test(text);
            const k = spring({ frame: Math.round((now - w.t + 0.04) * 30), fps: 30, config: { damping: 13, stiffness: 260, mass: 0.5 } });
            const on = now >= w.t - 0.04;
            return (
              <span key={i} style={{
                fontFamily: key && !indic ? serif : sans, fontStyle: key && !indic ? "italic" : "normal", fontWeight: key && !indic ? 400 : key ? 800 : 700, fontSize: key ? (indic ? 78 : 104) : indic ? 64 : 68, lineHeight: "108px",
                color: key ? pal.pop : on && now < w.e ? LIGHT : "rgba(255,252,247,.88)", opacity: on ? 1 : 0, display: "inline-block",
                transform: `translateY(${(1 - k) * 34}px) scale(${0.8 + 0.2 * k})`, textShadow: "0 3px 18px rgba(20,8,36,.75)",
              }}>{text}</span>
            );
          })}
        </div>
      )}
    </>
  );
};

const Tag: React.FC<{ story: Story }> = ({ story }) => {
  const now = useT();
  const pal = usePalette();
  const { sans } = useType(story.tag?.text);
  const a = story.scenes[story.tag!.from]?.from + 0.35, z = story.scenes[story.tag!.to]?.to - 0.25;
  if (!(now >= a && now <= z + 0.3)) return null;
  const k = pop(now, a, 16, 160) * interpolate(now, [z, z + 0.3], [1, 0], clamp);
  return (
    <div style={{ position: "absolute", left: 70, top: 1110, transform: `translateX(${(1 - k) * -900}px)`, display: "flex", alignItems: "center", gap: 16, background: LIGHT, borderRadius: 99, padding: "14px 32px 14px 22px", boxShadow: "0 10px 26px rgba(20,14,36,.3)" }}>
      <div style={{ width: 22, height: 22, borderRadius: 11, background: pal.primary }} />
      <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 34, color: pal.ink }}>{story.tag!.text}</div>
    </div>
  );
};

// ------------------------------------------------------------------ end card: the only place the logo appears
export const End: React.FC<{ story: Pick<Story, "end"> }> = ({ story }) => {
  const b = useBrand();
  const e = story.end;
  const pal = usePalette();
  const { sans, serif } = useType([e.line1, e.line2, e.rating, e.note, e.button, b.cta, b.address, b.name].join(""));
  const fr = useCurrentFrame();
  const sp = (d: number, damping = 16) => spring({ frame: fr - d, fps: 30, config: { damping, stiffness: 150 } });
  const up = (d: number) => ({ opacity: Math.min(1, Math.max(0, sp(d))), transform: `translateY(${(1 - sp(d)) * 60}px)` });
  const r = interpolate(fr, [0, 11], [0, 1500], { ...clamp, easing: Easing.in(Easing.quad) });
  const line2 = e.line2 ?? "";
  return (
    <AbsoluteFill style={{ background: pal.cream, clipPath: `circle(${r}px at 50% 44%)`, fontFamily: sans, color: pal.ink }}>
      <Pattern color={pal.dark} />
      <div style={{ position: "absolute", left: 110, width: 860, top: 260, height: 400, display: "flex", alignItems: "center", justifyContent: "center", clipPath: `inset(-20% ${interpolate(fr, [6, 24], [100, -20], { ...clamp, easing: Easing.out(Easing.cubic) })}% -20% -20%)`, transform: `scale(${0.82 + 0.18 * sp(6, 11)})` }}>
        {b.logo ? <Img src={staticFile(b.logo)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} /> : <div style={{ fontWeight: 800, fontSize: 96, textAlign: "center", color: pal.dark }}>{b.name}</div>}
      </div>
      <div style={{ position: "absolute", left: 60, right: 60, top: 725, textAlign: "center", ...up(26) }}>
        <div style={{ fontWeight: 800, fontSize: fit(e.line1 ?? "0", 96), letterSpacing: INDIC.test(e.line1 ?? "") ? 0 : "-0.04em", lineHeight: 1.15, color: pal.dark }}>{e.line1}</div>
        <div style={{ fontFamily: INDIC.test(line2) ? sans : serif, fontStyle: INDIC.test(line2) ? "normal" : "italic", fontWeight: INDIC.test(line2) ? 800 : 400, fontSize: Math.min(148, 1300 / Math.max(1, em(line2))), lineHeight: 1.15, color: pal.primary }}>{line2}</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1035, display: "flex", justifyContent: "center" }}>
        <div style={up(36)}><div style={{ transform: `scale(${1 + 0.025 * Math.sin(Math.max(0, fr - 50) / 5)})`, background: pal.primary, color: textOn(pal.primary), borderRadius: 99, padding: "26px 60px 30px", textAlign: "center" }}>
          <div style={{ fontWeight: 700, fontSize: b.phone ? 40 : 60 }}>{e.button ?? b.cta}</div>
          {b.phone && <div style={{ fontWeight: 800, fontSize: 82, letterSpacing: "-0.02em", lineHeight: 1.1 }}>{b.phone}</div>}
        </div></div>
      </div>
      <div style={{ position: "absolute", left: 60, right: 60, top: 1285, textAlign: "center", ...up(44) }}>
        {e.rating && <div style={{ fontWeight: 700, fontSize: 40 }}><span style={{ color: pal.primary }}>★</span> {e.rating}</div>}
        {b.address && <div style={{ fontWeight: 600, fontSize: 35, marginTop: 12 }}>{b.address}</div>}
        {b.website && <div style={{ fontWeight: 700, fontSize: 35, marginTop: 8, color: pal.dark }}>{b.website}</div>}
        {e.note && <div style={{ fontWeight: 500, fontSize: 27, marginTop: 24, opacity: 0.72 }}>{e.note}</div>}
      </div>
    </AbsoluteFill>
  );
};

export const testimonialReel = (story: Story): ReelDef => {
  const Reel: React.FC<ReelProps> = ({ noMusic, showSafeZone }) => {
    const file = useFile();
    return (
      <AbsoluteFill style={{ background: "#E9E6DD" }}>
        {story.scenes.map((s, i) => (
          <Sequence key={i} from={f(s.from)} durationInFrames={f(s.to) - f(s.from)} name={`${i + 1} ${s.words.map((w) => w.w).join(" ").slice(0, 40)}`}>
            <SceneView s={s} prev={story.scenes[i - 1]} head={story.head} />
          </Sequence>
        ))}
        <Sequence durationInFrames={story.frames} layout="none"><Caps scenes={story.scenes} />{story.tag && <Tag story={story} />}</Sequence>
        <Sequence from={story.frames} name="end card"><End story={story} /></Sequence>
        <Audio src={file("speech.wav")} />
        <Audio src={file("sfx.wav")} volume={0.55} />
        {!noMusic && <Audio src={file("music.wav")} volume={0.9} />}
        <SafeZoneGuide show={showSafeZone} />
      </AbsoluteFill>
    );
  };
  return defineReel({ brand: story.brand, duration: story.frames / 30 + story.cta, cover: story.cover, title: story.title ?? "Testimonial", component: Reel });
};
