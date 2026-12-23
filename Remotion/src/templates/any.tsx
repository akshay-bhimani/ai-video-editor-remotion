import React from "react";
import {
  AbsoluteFill, Audio, Easing, INDIC, Img, OffthreadVideo, SafeZoneGuide, Sequence, defineReel, em, f, fitBlock, interpolate, mix, spring, textOn, useBrand,
  useCurrentFrame, useFile, useType, type ReelDef, type ReelProps,
} from "../kit";
import { End } from "./testimonial";

/**
 * Any kind of reel from data: Raw/<client>/<reel>/reel.json -> create.py -> this template. See REEL-TYPES.md.
 * A scene is one screen (text, clip, meme, chat, list, tip, compare, stat, chart, quiz, product, quote, beats).
 * A look decides colours, corners, borders, motion and transitions, always from the client's brand colours.
 */
type Move = "circle" | "slide" | "zoom" | "fade" | "cut";
type LookName = "clean" | "bold" | "playful" | "premium" | "neon";
type Item = string | { text: string; icon?: string; emoji?: string };
type Side = { title?: string; items?: string[]; src?: string };
type Scene = {
  type: string; from: number; to: number; times: number[]; bg?: string; in?: Move; sticker?: string; emoji?: string; back?: string;
  text?: string; sub?: string; src?: string; volume?: number; pos?: "top" | "center" | "bottom"; zoomAt?: number; shake?: boolean; captions?: boolean;
  messages?: { me?: boolean; text: string }[]; name?: string; title?: string; icon?: "number" | "check" | "cross" | "none"; items?: (Item | { src?: string; text?: string })[];
  number?: string | number; left?: Side; right?: Side; value?: number; prefix?: string; suffix?: string; label?: string;
  bars?: { label: string; value: number }[]; unit?: string; question?: string; options?: string[]; answer?: number; reveal?: number;
  price?: string; oldPrice?: string; badge?: string; features?: string[]; by?: string;
};
type Word = { w: string; t: number; e: number; hot?: number };
export type AnyReel = {
  brand: string; style: LookName; total: number; frames: number; cover: number; words: Word[]; progress?: boolean; handle?: string | null; voice?: string | null; voiceAt?: number;
  end: { line1?: string; line2?: string; rating?: string; note?: string; button?: string } | null; scenes: Scene[];
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const LIGHT = "#FFFCF7", GOOD = "#16A34A", BAD = "#E02D3C", TAIL = 0.35;
const lum = (h: string) => { const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** first colour that reads on the background */
const pick = (bg: string, list: string[], min = 3) => list.find((c) => contrast(c, bg) >= min) ?? [...list].sort((a, b) => contrast(b, bg) - contrast(a, bg))[0];

// ------------------------------------------------------------------ looks
const LOOKS: Record<LookName, { cycle: string[]; upper: boolean; radius: number; border: number; move: Move; damping: number; serif: boolean; tilt: number }> = {
  clean: { cycle: ["light", "white", "light", "primary"], upper: false, radius: 34, border: 0, move: "slide", damping: 17, serif: true, tilt: 0 },
  bold: { cycle: ["primary", "dark", "accent", "white"], upper: true, radius: 10, border: 0, move: "zoom", damping: 13, serif: false, tilt: 0 },
  playful: { cycle: ["accent", "light", "primary", "white"], upper: false, radius: 44, border: 7, move: "circle", damping: 9, serif: false, tilt: 2 },
  premium: { cycle: ["dark", "black"], upper: false, radius: 6, border: 0, move: "fade", damping: 24, serif: true, tilt: 0 },
  neon: { cycle: ["black"], upper: true, radius: 18, border: 3, move: "cut", damping: 15, serif: false, tilt: 0 },
};
type Pal = { name: LookName; base: string; fg: string; hot: string; card: string; cardFg: string; cardHot: string; edge: string; shadow: string; media: boolean } & (typeof LOOKS)[LookName];
const Ctx = React.createContext<Pal>(null as unknown as Pal);
const useLook = () => React.useContext(Ctx);
const useBase = (name?: string) => {
  const c = useBrand().colors;
  return ({ primary: c.primary, accent: c.accent, dark: mix(c.dark, "#000000", 0.25), light: mix(c.primary, "#FFFFFF", 0.91), white: "#FFFFFF", black: "#0B0B12" } as Record<string, string>)[name ?? "light"] ?? name!;
};
const usePal = (look: LookName, bg: string, media: boolean): Pal => {
  const c = useBrand().colors, L = LOOKS[look], solid = useBase(bg);
  const base = media ? "#111118" : solid, ink = mix(c.dark, "#000000", 0.35);
  const isDark = lum(base) < 0.18, soft = look === "premium" || look === "neon";
  const lift = mix(c.primary, "#FFFFFF", 0.35);
  const card = soft && isDark ? mix(base, "#FFFFFF", 0.09) : "#FFFFFF";
  return {
    ...L, name: look, base, media, fg: contrast(LIGHT, base) >= 3 ? LIGHT : ink, hot: media ? mix(c.primary, "#FFFFFF", 0.55) : pick(base, look === "bold" || look === "playful" ? [c.accent, c.primary, lift, ink, LIGHT] : [c.primary, lift, c.accent, ink, LIGHT], isDark ? 5 : 3),
    card, cardFg: contrast(LIGHT, card) >= 4.5 ? LIGHT : ink, cardHot: pick(card, [c.primary, c.accent, lift, ink]), edge: look === "neon" ? lift : ink,
    shadow: look === "playful" ? `10px 12px 0 ${ink}` : look === "neon" ? `0 0 34px ${c.primary}88` : "0 18px 44px rgba(16,14,30,.18)",
  };
};
const cardStyle = (L: Pal): React.CSSProperties => ({ background: L.card, color: L.cardFg, borderRadius: L.radius, border: L.border ? `${L.border}px solid ${L.edge}` : L.name === "premium" ? `2px solid ${L.hot}66` : undefined, boxShadow: L.shadow });

// ------------------------------------------------------------------ helpers
/** seconds since the scene started */
const useT = () => useCurrentFrame() / 30;
const useSpring = (at: number, damping?: number) => {
  const L = useLook(), fr = useCurrentFrame();
  return spring({ frame: Math.round(fr - at * 30), fps: 30, config: { damping: damping ?? L.damping, stiffness: L.name === "premium" ? 80 : 190, mass: 0.7 } });
};
const Pop: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties; from?: "up" | "left" | "right" | "scale"; tilt?: number }> = ({ at, children, style, from = "up", tilt = 0 }) => {
  const k = useSpring(at), t = useT();
  const move = from === "up" ? `translateY(${(1 - k) * 90}px)` : from === "scale" ? `scale(${0.4 + 0.6 * k})` : `translateX(${(1 - k) * (from === "left" ? -700 : 700)}px)`;
  return <div style={{ ...style, opacity: t < at ? 0 : Math.min(1, (t - at) * 9), transform: `${move} rotate(${tilt}deg)` }}>{children}</div>;
};

/** *accent* words; the stars may span several words */
const parse = (text: string) => {
  let on = false;
  return text.split("\n").map((p) => p.split(/\s+/).filter(Boolean).map((raw) => {
    const hot = on || raw.includes("*");
    if ((raw.match(/\*/g) ?? []).length % 2) on = !on;
    return { w: raw.replace(/\*/g, ""), hot };
  }));
};
const plain = (t: string) => t.replace(/\*/g, "");

/** Text that always fits its box and comes in word by word, in the style of the look */
const T: React.FC<{ text: string; w?: number; h: number; max: number; at?: number; color?: string; hot?: string; weight?: number; calm?: boolean; align?: "center" | "left"; step?: number }> = ({ text, w = 900, h, max, at = 0, color, hot, weight = 800, calm, align = "center", step = 0.075 }) => {
  const L = useLook(), t = useT(), fr = useCurrentFrame();
  const { sans, serif } = useType(text);
  const indic = INDIC.test(text), up = L.upper && !calm && !indic, lh = indic ? 1.4 : calm ? 1.25 : 1.08;
  const shown = up ? plain(text).toUpperCase() : plain(text), size = fitBlock(shown, w, h, max, lh);
  let n = 0;
  return (
    <div style={{ width: w, textAlign: align }}>
      {parse(text).map((para, p) => (
        <div key={p} style={{ display: "flex", flexWrap: "wrap", justifyContent: align === "center" ? "center" : "flex-start", columnGap: size * 0.26 }}>
          {para.map((x, i) => {
            const s0 = at + n++ * step, k = calm ? Math.min(1, Math.max(0, (t - at) * 5)) : spring({ frame: Math.round(fr - s0 * 30), fps: 30, config: { damping: L.damping, stiffness: 210, mass: 0.6 } });
            const it = x.hot && L.serif && !INDIC.test(x.w) && !calm;
            const tf = calm ? undefined : L.name === "bold" ? `scale(${1.7 - 0.7 * k})` : L.name === "playful" ? `translateY(${(1 - k) * 80}px) rotate(${(1 - k) * (i % 2 ? 14 : -14)}deg)` : L.name === "premium" ? `translateY(${(1 - k) * 26}px)` : `translateY(${(1 - k) * 60}px)`;
            const flick = L.name === "neon" && !calm && t - s0 < 0.2 ? (Math.floor((t - s0) * 30) % 2 ? 0.25 : 1) : 1;
            return (
              <span key={i} style={{
                display: "inline-block", fontFamily: it ? serif : sans, fontStyle: it ? "italic" : "normal", fontWeight: it ? 400 : weight, fontSize: it ? size * 1.1 : size, lineHeight: `${size * lh}px`, letterSpacing: indic || calm ? 0 : "-0.03em",
                ...(x.hot && !hot && !calm && L.hot === L.fg ? { background: L.fg, color: L.base, padding: "0 0.16em", borderRadius: L.radius / 2 } : { color: x.hot ? hot ?? L.hot : color ?? L.fg }), textTransform: up ? "uppercase" : "none", opacity: t < s0 ? 0 : Math.min(1, k * 1.6) * flick, transform: tf,
                textShadow: L.media && !calm ? "0 4px 26px rgba(0,0,0,.65)" : L.name === "neon" && x.hot ? `0 0 30px ${L.hot}AA` : undefined,
              }}>{x.w}</span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

const Media: React.FC<{ src: string; style: React.CSSProperties; volume?: number; dur?: number }> = ({ src, style, volume = 0, dur = 1e9 }) => {
  const file = useFile();
  return /\.(mp4|mov|m4v|webm)$/i.test(src)
    ? <OffthreadVideo src={file(src)} muted={!volume} volume={(fr) => interpolate(fr, [f(dur) - 3, f(dur)], [volume, 0], clamp)} style={style} />
    : <Img src={file(src)} style={style} />;
};
/** punch-in on the funny / important moment, optional handheld shake */
const useCamera = (s: Scene, slow = 0.05) => {
  const t = useT(), d = s.to - s.from;
  const z = 1 + slow * Math.min(1, t / d) + (s.zoomAt != null ? interpolate(t, [s.zoomAt, s.zoomAt + 0.12], [0, 0.55], clamp) : 0);
  const amp = s.shake && t > (s.zoomAt ?? 0) ? 9 : 0;
  return `translate(${Math.sin(t * 61) * amp}px, ${Math.cos(t * 47) * amp}px) scale(${z})`;
};
const FULL: React.CSSProperties = { position: "absolute", width: "100%", height: "100%", objectFit: "cover" };

// ------------------------------------------------------------------ scenes. `H` = usable height (smaller when captions are on)
type P = { s: Scene; d: number; H: number };
const Emoji: React.FC<{ e?: string; size?: number; at?: number }> = ({ e, size = 210, at = 0.05 }) => (e ? <Pop at={at} from="scale"><div style={{ fontSize: size, lineHeight: 1.15, transform: `rotate(${Math.sin(useT() * 5) * 5}deg)` }}>{e}</div></Pop> : null);

const TextS: React.FC<P> = ({ s, H }) => (
  <>
    <Emoji e={s.emoji} />
    <T text={s.text!} h={H * (s.sub || s.emoji ? 0.52 : 0.75)} max={196} at={s.emoji ? 0.15 : 0} />
    {s.sub && <T text={s.sub} h={H * 0.2} max={58} at={0.5} calm weight={600} w={820} />}
  </>
);

const ClipS: React.FC<P> = ({ s, d }) => {
  const cam = useCamera(s);
  const top = s.pos === "center" ? 700 : s.pos === "bottom" ? (s.captions ? 820 : 1100) : 235;
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: "#000" }}>
      <Media src={s.src!} volume={s.volume ?? (s.captions ? 1 : 0)} dur={d} style={{ ...FULL, transform: cam, transformOrigin: "50% 38%" }} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.5), rgba(0,0,0,0) 34%, rgba(0,0,0,0) 58%, rgba(0,0,0,.55))" }} />
      {s.text && <div style={{ position: "absolute", left: 90, top, height: 380, display: "flex", alignItems: s.pos === "center" ? "center" : s.pos === "bottom" ? "flex-end" : "flex-start" }}><T text={s.text} h={380} max={118} /></div>}
    </AbsoluteFill>
  );
};

/** the classic: joke on top, reaction below */
const MemeS: React.FC<P> = ({ s, d }) => {
  const L = useLook(), cam = useCamera(s, 0.02);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 80, top: 230, height: 330, display: "flex", alignItems: "center" }}><T text={s.text!} w={920} h={330} max={84} calm align="left" weight={700} /></div>
      <div style={{ position: "absolute", left: 60, top: 600, width: 960, height: 900, overflow: "hidden", borderRadius: L.radius, border: L.border ? `${L.border}px solid ${L.edge}` : undefined }}>
        <Media src={s.src!} volume={s.volume ?? 0} dur={d} style={{ ...FULL, objectPosition: "50% 25%", transform: cam, transformOrigin: "50% 36%" }} />
      </div>
    </AbsoluteFill>
  );
};

const ChatS: React.FC<P> = ({ s, H }) => {
  const L = useLook(), t = useT();
  const { sans } = useType((s.messages ?? []).map((m) => m.text).join("") + (s.name ?? ""));
  const size = 50, wide = 640;
  const rows = s.messages!.map((m, i) => {
    let lines = 1, x = 0, longest = 0;
    for (const w of m.text.split(/\s+/)) { const n = em(w) * size * 1.12 + 14; if (x && x + n > wide) { lines++; x = 0; } x += n; longest = Math.max(longest, x); }
    return { m, at: s.times[i], h: lines * 68 + 52, w: Math.min(wide, longest) + 72 };
  });
  const box = H - 150, used = rows.reduce((a, r) => a + (t >= r.at - 0.45 ? (r.h + 22) * Math.min(1, (t - r.at + 0.45) * 7) : 0), 0);
  let y = 0;
  return (
    <div style={{ ...cardStyle(L), width: 900, height: H - 20, overflow: "hidden", position: "relative", fontFamily: sans }}>
      <div style={{ height: 116, display: "flex", alignItems: "center", gap: 22, padding: "0 34px", background: L.cardHot, color: textOn(L.cardHot), fontWeight: 700, fontSize: 42 }}>
        <div style={{ width: 68, height: 68, borderRadius: 34, background: "rgba(255,255,255,.28)", display: "flex", alignItems: "center", justifyContent: "center" }}>{[...(s.name ?? "?")][0]}</div>{s.name ?? "Chat"}
      </div>
      <div style={{ position: "absolute", left: 30, right: 30, top: 140, transform: `translateY(${Math.min(0, box - 20 - used)}px)` }}>
        {rows.map((r, i) => {
          const top = y; y += r.h + 22;
          if (t < r.at - 0.45) return null;
          const typing = t < r.at && !r.m.me, k = Math.min(1, Math.max(0, (t - r.at) * 9));
          if (r.m.me && t < r.at) return null;
          const bg = r.m.me ? L.cardHot : mix(L.card, L.cardFg, 0.1);
          return (
            <div key={i} style={{ position: "absolute", top, [r.m.me ? "right" : "left"]: 0, background: bg, color: r.m.me ? textOn(bg) : L.cardFg, borderRadius: 36, padding: "26px 32px", boxSizing: "border-box", whiteSpace: typing ? "nowrap" : undefined, fontSize: size, lineHeight: "68px", fontWeight: 600, width: typing ? 150 : r.w, transform: typing ? undefined : `scale(${0.8 + 0.2 * k})`, transformOrigin: r.m.me ? "100% 100%" : "0 100%" }}>
              {typing ? "•".repeat(1 + (Math.floor(t * 8) % 3)) : r.m.text}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const Mark: React.FC<{ kind: string; n: number; size: number; emoji?: string }> = ({ kind, n, size, emoji }) => {
  const L = useLook(), { sans } = useType();
  if (emoji) return <div style={{ fontSize: size * 0.8, width: size, textAlign: "center", lineHeight: 1.1 }}>{emoji}</div>;
  const bg = kind === "check" ? GOOD : kind === "cross" ? BAD : L.cardHot;
  return (
    <div style={{ width: size, height: size, borderRadius: size, background: bg, color: textOn(bg), flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: sans, fontWeight: 800, fontSize: size * 0.56 }}>
      {kind === "check" || kind === "cross" ? <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={4.5} strokeLinecap="round"><path d={kind === "check" ? "M4 13l5 5L20 6" : "M5 5l14 14M19 5L5 19"} /></svg> : n}
    </div>
  );
};
const Row: React.FC<{ at: number; kind: string; n: number; text: string; h: number; w?: number; emoji?: string; from?: "left" | "right" }> = ({ at, kind, n, text, h, w = 900, emoji, from = "left" }) => {
  const L = useLook(), mark = kind === "none" && !emoji ? 0 : Math.min(84, h * 0.6);
  return (
    <Pop at={at} from={from} tilt={L.tilt * (n % 2 ? -0.5 : 0.5)}>
      <div style={{ ...cardStyle(L), width: w, height: h, display: "flex", alignItems: "center", gap: 28, padding: "0 34px" }}>
        {mark > 0 && <Mark kind={kind} n={n} size={mark} emoji={emoji} />}
        <T text={text} w={w - 68 - (mark ? mark + 28 : 0)} h={h - 26} max={54} at={at} calm align="left" weight={700} color={L.cardFg} hot={L.cardHot} />
      </div>
    </Pop>
  );
};

const ListS: React.FC<P> = ({ s, H }) => {
  const items = s.items as Item[], head = s.title ? 270 : 0, h = Math.min(170, (H - head - 40) / items.length - 24);
  return (
    <>
      {s.title && <T text={s.title} h={head - 20} max={112} />}
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        {items.map((x, i) => { const o = typeof x === "string" ? { text: x } : x; return <Row key={i} at={s.times[i]} kind={o.icon ?? s.icon ?? "number"} emoji={o.emoji} n={i + 1} text={o.text} h={h} />; })}
      </div>
    </>
  );
};

const TipS: React.FC<P> = ({ s, d, H }) => {
  const L = useLook(), { sans } = useType(String(s.number ?? "")), pic = s.src ? H * 0.42 : 0;
  return (
    <>
      {s.number != null && !s.src && <Pop at={0} from="scale"><div style={{ fontFamily: sans, fontWeight: 800, fontSize: 330, lineHeight: 0.95, color: L.hot }}>{s.number}</div></Pop>}
      {s.src && (
        <Pop at={0.05} from="scale" tilt={-L.tilt}>
          <div style={{ position: "relative", width: 860, height: pic }}>
            <div style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: L.radius, border: L.border ? `${L.border}px solid ${L.edge}` : undefined, boxShadow: L.shadow }}><Media src={s.src} dur={d} style={FULL} /></div>
            {s.number != null && <div style={{ position: "absolute", left: -20, top: -34, width: 130, height: 130, borderRadius: 65, background: L.cardHot, color: textOn(L.cardHot), display: "flex", alignItems: "center", justifyContent: "center", fontFamily: sans, fontWeight: 800, fontSize: 74 }}>{s.number}</div>}
          </div>
        </Pop>
      )}
      <Emoji e={s.emoji} size={170} />
      <T text={s.title!} h={H * 0.27} max={128} at={0.15} />
      {s.text && <T text={s.text} h={H * 0.18} max={54} at={0.55} calm weight={600} w={840} />}
    </>
  );
};

const Tagline: React.FC<{ text: string; bg: string; at: number; style: React.CSSProperties }> = ({ text, bg, at, style }) => {
  const { sans } = useType(text);
  return <Pop at={at} from="scale" style={{ position: "absolute", ...style }}><div style={{ background: bg, color: textOn(bg), fontFamily: sans, fontWeight: 800, fontSize: 52, padding: "16px 36px", borderRadius: 99, whiteSpace: "nowrap" }}>{text}</div></Pop>;
};
const CompareS: React.FC<P> = ({ s, d, H }) => {
  const L = useLook(), t = useT(), a = s.left!, b = s.right!;
  if (a.src && b.src) {
    const x = interpolate(t, [0.7, d * 0.45, d * 0.62, d - 0.4], [1080, 330, 330, 0], { ...clamp, easing: Easing.inOut(Easing.cubic) });
    return (
      <AbsoluteFill style={{ background: "#000" }}>
        <Media src={a.src} dur={d} style={FULL} />
        <AbsoluteFill style={{ clipPath: `inset(0 0 0 ${x}px)` }}><Media src={b.src} dur={d} style={FULL} /></AbsoluteFill>
        <div style={{ position: "absolute", left: x - 5, top: 0, bottom: 0, width: x > 2 && x < 1078 ? 10 : 0, background: "#fff" }} />
        {x > 330 - 1 && <Tagline text={a.title ?? "Before"} bg="#1F1F28" at={0.1} style={{ left: 80, top: 250 }} />}
        {x < 700 && <Tagline text={b.title ?? "After"} bg={L.cardHot} at={0.8} style={{ right: 90, top: 250 }} />}
      </AbsoluteFill>
    );
  }
  const n = Math.max(a.items?.length ?? 0, b.items?.length ?? 0), h = Math.min(150, (H / 2 - 150) / Math.max(1, n) - 18);
  return (
    <>
      {[a, b].map((side, k) => (
        <div key={k} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
          <T text={side.title ?? ""} h={110} max={92} at={k ? 0.35 : 0} hot={k ? GOOD : BAD} />
          {(side.items ?? []).map((x, i) => <Row key={i} at={s.times[i * 2 + k] ?? 0.6} kind={k ? "check" : "cross"} n={i} text={x} h={h} from={k ? "right" : "left"} />)}
        </div>
      ))}
    </>
  );
};

const StatS: React.FC<P> = ({ s, H }) => {
  const L = useLook(), t = useT(), { sans } = useType((s.prefix ?? "") + (s.suffix ?? ""));
  const dec = (String(s.value).split(".")[1] ?? "").length, show = (v: number) => `${s.prefix ?? ""}${v.toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec })}${s.suffix ?? ""}`;
  const v = interpolate(t, [0.2, 1.3], [0, s.value!], { ...clamp, easing: Easing.out(Easing.cubic) }), hit = useSpring(1.3, 8);
  return (
    <>
      <Emoji e={s.emoji} size={170} />
      <div style={{ fontFamily: sans, fontWeight: 800, fontSize: Math.min(400, 900 / (em(show(s.value!)) * 1.05)), lineHeight: 1, letterSpacing: "-0.04em", color: L.hot, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", transform: `scale(${1 + (t > 1.3 ? 0.08 * (1 - hit) : 0)})` }}>{show(v)}</div>
      {s.label && <T text={s.label} h={H * 0.3} max={92} at={0.5} />}
    </>
  );
};

const ChartS: React.FC<P> = ({ s, H }) => {
  const L = useLook(), fr = useCurrentFrame(), bars = s.bars!, top = Math.max(...bars.map((b) => b.value)), { sans } = useType(bars.map((b) => b.label).join(""));
  const h = Math.min(170, (H - 330) / bars.length - 20);
  return (
    <>
      {s.title && <T text={s.title} h={260} max={100} />}
      <div style={{ width: 900, display: "flex", flexDirection: "column", gap: 20 }}>
        {bars.map((b, i) => {
          const k = interpolate(fr / 30, [s.times[i], s.times[i] + 0.8], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) }), best = b.value === top;
          return (
            <div key={i} style={{ height: h, fontFamily: sans, color: L.fg }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: Math.min(46, h * 0.36), lineHeight: 1.3 }}><span>{b.label}</span><span>{(b.value * k).toLocaleString("en-IN", { maximumFractionDigits: Number.isInteger(b.value) ? 0 : 1 })}{s.unit}</span></div>
              <div style={{ height: h * 0.42, borderRadius: 99, background: `${L.fg}22`, overflow: "hidden" }}><div style={{ width: `${(b.value / top) * 100 * k}%`, height: "100%", borderRadius: 99, background: best ? L.hot : `${L.fg}88` }} /></div>
            </div>
          );
        })}
      </div>
    </>
  );
};

const QuizS: React.FC<P> = ({ s, H }) => {
  const L = useLook(), t = useT(), { sans } = useType(), r = s.reveal!, open = t >= r, t0 = s.times[s.times.length - 1] + 0.3;
  const left = Math.max(0, Math.min(1, (r - t) / (r - t0))), h = Math.min(140, (H - 560) / s.options!.length - 22);
  return (
    <>
      <T text={s.question!} h={300} max={104} />
      <div style={{ position: "relative", width: 150, height: 150 }}>
        <svg width={150} height={150} style={{ transform: "rotate(-90deg)" }}><circle cx={75} cy={75} r={64} fill="none" stroke={`${L.fg}30`} strokeWidth={13} /><circle cx={75} cy={75} r={64} fill="none" stroke={open ? GOOD : L.hot} strokeWidth={13} strokeDasharray={402} strokeDashoffset={open ? 0 : 402 * (1 - left)} /></svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: sans, fontWeight: 800, fontSize: 64, color: L.fg }}>{open ? "✓" : Math.max(1, Math.ceil(r - t))}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        {s.options!.map((o, i) => {
          const yes = open && i === s.answer;
          return (
            <Pop key={i} at={s.times[i]}>
              <div style={{ ...cardStyle(L), width: 860, height: h, display: "flex", alignItems: "center", gap: 28, padding: "0 32px", ...(yes ? { background: GOOD } : {}), opacity: open && !yes ? 0.4 : 1, transform: `scale(${yes ? 1.04 : 1})` }}>
                <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 54, color: yes ? "#fff" : L.cardHot, width: 50 }}>{"ABCD"[i]}</div>
                <T text={o} w={700} h={h - 24} max={54} at={s.times[i]} calm align="left" weight={700} color={yes ? "#fff" : L.cardFg} />
              </div>
            </Pop>
          );
        })}
      </div>
    </>
  );
};

const ProductS: React.FC<P> = ({ s, d, H }) => {
  const L = useLook(), t = useT(), k = useSpring(0.1), { sans } = useType((s.price ?? "") + (s.oldPrice ?? "") + (s.badge ?? ""));
  const n = s.features?.length ?? 0, foot = (s.name ? 150 : 0) + (s.price ? 130 : 0), pic = H - foot - Math.ceil(n / 2) * 112 - 90, cut = /\.png$/i.test(s.src!);
  return (
    <>
      <div style={{ position: "relative", width: 900, height: pic, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "absolute", width: pic * 0.86, height: pic * 0.86, borderRadius: "50%", background: L.hot, opacity: cut ? 0.22 : 0, transform: `scale(${k * (1 + 0.03 * Math.sin(t * 3))})` }} />
        <div style={{ transform: `translateY(${(1 - k) * 700 + Math.sin(t * 2.2) * 12}px) rotate(${(1 - k) * 18 + Math.sin(t * 1.4) * (cut ? 2.5 : 0)}deg) scale(${1 + (0.05 * t) / d})` }}>
          <Media src={s.src!} dur={d} style={{ maxWidth: 820, maxHeight: pic - 20, objectFit: "contain", display: "block", borderRadius: cut ? 0 : L.radius, filter: cut ? "drop-shadow(0 34px 34px rgba(10,8,24,.38))" : undefined }} />
        </div>
        {s.badge && <Pop at={0.7} from="scale" style={{ position: "absolute", right: 10, top: 10 }} tilt={10}><div style={{ width: 230, height: 230, borderRadius: 115, background: BAD, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: sans, fontWeight: 800, fontSize: fitBlock(s.badge, 175, 160, 70), lineHeight: 1.05 }}>{s.badge}</div></Pop>}
      </div>
      {s.name && <T text={s.name} h={140} max={104} at={0.35} />}
      {s.price && (
        <Pop at={0.6}><div style={{ display: "flex", alignItems: "baseline", gap: 30, fontFamily: sans, fontWeight: 800 }}>
          <span style={{ fontSize: 100, lineHeight: 1.1, color: L.hot }}>{s.price}</span>{s.oldPrice && <span style={{ fontSize: 56, color: L.fg, opacity: 0.65, textDecoration: "line-through" }}>{s.oldPrice}</span>}
        </div></Pop>
      )}
      {n > 0 && <div style={{ width: 920, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 20 }}>{s.features!.map((x, i) => <Row key={i} at={s.times[i]} kind="check" n={i} text={x} h={92} w={n === 1 ? 700 : 450} from={i % 2 ? "right" : "left"} />)}</div>}
    </>
  );
};

const QuoteS: React.FC<P> = ({ s, H }) => {
  const L = useLook(), { serif } = useType();
  return (
    <>
      <Pop at={0} from="scale"><div style={{ fontFamily: serif, fontSize: 380, lineHeight: 0.9, height: 190, color: L.hot }}>“</div></Pop>
      <T text={s.text!} h={H * 0.55} max={124} at={0.15} step={0.1} />
      {s.by && <T text={`— ${s.by}`} h={90} max={48} at={0.8} calm weight={600} />}
    </>
  );
};

/** one word, photo or clip on every beat */
const BeatsS: React.FC<P & { look: LookName }> = ({ s, d, look }) => {
  const fr = useCurrentFrame();
  return <>{s.items!.map((x, i) => {
    const a = f(s.times[i]), b = i + 1 < s.items!.length ? f(s.times[i + 1]) : f(d + TAIL);
    return fr >= a && fr < b ? <Sequence key={i} from={a} durationInFrames={b - a}><Beat x={typeof x === "string" ? { text: x } : x} i={i} look={look} /></Sequence> : null;
  })}</>;
};
const Beat: React.FC<{ x: { text?: string; src?: string }; i: number; look: LookName }> = ({ x, i, look }) => {
  const cyc = LOOKS[look].cycle, L = usePal(look, cyc.length > 2 ? cyc[i % cyc.length] : ["black", "primary", "white"][i % 3], !!x.src), fr = useCurrentFrame();
  return (
    <Ctx.Provider value={L}>
      <AbsoluteFill style={{ background: L.base, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {x.src && <Media src={x.src} style={{ ...FULL, transform: `scale(${interpolate(fr, [0, 5, 40], [1.25, 1.06, 1.12], clamp)})` }} />}
        {x.src && x.text && <AbsoluteFill style={{ background: "rgba(0,0,0,.35)" }} />}
        {x.text && <div style={{ position: "relative", transform: `scale(${interpolate(fr, [0, 4], [1.25, 1], clamp)})`, marginTop: -160 }}><T text={x.text} w={940} h={800} max={300} step={0} at={-1} /></div>}
      </AbsoluteFill>
    </Ctx.Provider>
  );
};

// ------------------------------------------------------------------ frame around a scene
const SCENES: Record<string, React.FC<P>> = { text: TextS, clip: ClipS, meme: MemeS, chat: ChatS, list: ListS, tip: TipS, compare: CompareS, stat: StatS, chart: ChartS, quiz: QuizS, product: ProductS, quote: QuoteS };
const FULLSCREEN = (s: Scene) => s.type === "clip" || s.type === "meme" || s.type === "beats" || (s.type === "compare" && !!s.left?.src);

const Backdrop: React.FC<{ s: Scene; d: number }> = ({ s, d }) => {
  const L = useLook(), t = useT(), c = L.fg;
  if (s.back) return <><Media src={s.back} dur={d} style={{ ...FULL, transform: `scale(${1.03 + (0.07 * t) / d})` }} /><AbsoluteFill style={{ background: "rgba(8,8,16,.58)" }} /></>;
  if (L.name === "neon") return <AbsoluteFill style={{ backgroundImage: `linear-gradient(${L.hot}26 2px, transparent 2px), linear-gradient(90deg, ${L.hot}26 2px, transparent 2px)`, backgroundSize: "90px 90px", backgroundPosition: `0 ${t * 40}px`, maskImage: "radial-gradient(circle at 50% 45%, black, transparent 75%)", WebkitMaskImage: "radial-gradient(circle at 50% 45%, black, transparent 75%)" }} />;
  if (L.name === "premium") return <AbsoluteFill style={{ background: `radial-gradient(circle at ${40 + 14 * Math.sin(t * 0.7)}% 22%, ${L.hot}38, transparent 58%)` }} />;
  if (L.name === "playful") return <AbsoluteFill style={{ opacity: 0.2, transform: `rotate(${t * 5}deg) scale(1.9)`, background: `repeating-conic-gradient(${c}55 0 10deg, transparent 10deg 20deg)` }} />;
  if (L.name === "bold") return <AbsoluteFill style={{ opacity: 0.1, backgroundImage: `repeating-linear-gradient(-45deg, ${c} 0 14px, transparent 14px 70px)`, backgroundPosition: `${t * 60}px 0` }} />;
  return <AbsoluteFill style={{ opacity: 0.13, backgroundImage: `radial-gradient(${c} 3.2px, transparent 3.6px)`, backgroundSize: "36px 36px", maskImage: "linear-gradient(200deg, black, transparent 55%)", WebkitMaskImage: "linear-gradient(200deg, black, transparent 55%)" }} />;
};

const SceneView: React.FC<{ s: Scene; i: number; reel: AnyReel }> = ({ s, i, reel }) => {
  const look = reel.style, cyc = LOOKS[look].cycle, fr = useCurrentFrame(), d = s.to - s.from;
  const L = usePal(look, s.bg ?? cyc[i % cyc.length], !!s.back || s.type === "clip");
  const move = i === 0 ? "cut" : s.in ?? (s.type === "beats" ? "cut" : L.move), e = Easing.out(Easing.cubic), k = interpolate(fr, [0, 9], [0, 1], { ...clamp, easing: e });
  const enter: React.CSSProperties = move === "circle" ? { clipPath: `circle(${interpolate(fr, [0, 10], [0, 1500], { ...clamp, easing: Easing.in(Easing.quad) })}px at 50% 45%)` } : move === "slide" ? { transform: `translateY(${(1 - k) * 1920}px)` } : move === "zoom" ? { transform: `scale(${1.35 - 0.35 * k})`, opacity: Math.min(1, fr / 4) } : move === "fade" ? { opacity: Math.min(1, fr / 10) } : {};
  const talk = reel.words.some((w) => w.t >= s.from - 0.2 && w.t < s.to), bottom = talk ? 1210 : 1500, C = SCENES[s.type];
  return (
    <Ctx.Provider value={L}>
      <AbsoluteFill style={{ background: L.name === "premium" && !L.media ? `linear-gradient(170deg, ${mix(L.base, "#FFFFFF", 0.05)}, ${mix(L.base, "#000000", 0.35)})` : L.base, overflow: "hidden", ...enter }}>
        {s.type !== "clip" && s.type !== "beats" && <Backdrop s={s} d={d} />}
        {s.type === "beats" ? <BeatsS s={s} d={d} H={0} look={look} /> : FULLSCREEN(s) ? <C s={s} d={d} H={bottom - 230} /> : (
          <div style={{ position: "absolute", left: 0, right: 0, top: 230, height: bottom - 230, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 34 }}><C s={s} d={d} H={bottom - 230} /></div>
        )}
        {s.sticker && <Pop at={s.type === "chat" ? s.times[s.times.length - 1] + 0.5 : Math.min(0.9, d * 0.4)} from="scale" tilt={12} style={{ position: "absolute", right: 70, top: s.type === "meme" ? 1290 : bottom - 210 }}><div style={{ fontSize: 190, lineHeight: 1.1, filter: "drop-shadow(0 10px 12px rgba(0,0,0,.3))" }}>{s.sticker}</div></Pop>}
      </AbsoluteFill>
    </Ctx.Provider>
  );
};

// ------------------------------------------------------------------ captions for a voice-over or a talking clip
const Captions: React.FC<{ reel: AnyReel }> = ({ reel }) => {
  const now = useCurrentFrame() / 30, b = useBrand();
  const pages = React.useMemo(() => {
    const out: Word[][] = [];
    reel.words.forEach((w, i) => {
      const cur = out[out.length - 1], last = reel.words[i - 1];
      const cut = !cur || cur.length >= 5 || w.t - last.e > 0.6 || (cur.length > 1 && /[.?!।]$/.test(last.w)) || reel.scenes.some((s) => s.from > last.t && s.from <= w.t);
      cut ? out.push([w]) : cur.push(w);
    });
    return out;
  }, [reel]);
  const at = pages.findIndex((p, i) => now >= p[0].t - 0.05 && now < Math.min(p[p.length - 1].e + 0.4, (pages[i + 1]?.[0].t ?? 1e9) - 0.05));
  const lastWord = pages[at]?.[pages[at].length - 1], next = lastWord && reel.scenes.find((s) => s.from > lastWord.t);
  const { sans } = useType(reel.words.map((w) => w.w).join(""));
  if (at < 0 || (next && now >= Math.max(next.from, lastWord.e))) return null;
  const p = pages[at], indic = p.some((w) => INDIC.test(w.w)), size = fitBlock(p.map((w) => w.w).join(" "), 800, 210, 72, indic ? 1.4 : 1.2), hot = pick("#14141C", [b.colors.accent, b.colors.primary, "#FFD60A"], 4.5);
  const k = spring({ frame: Math.round((now - p[0].t + 0.05) * 30), fps: 30, config: { damping: 15, stiffness: 260, mass: 0.5 } });
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: 1250, height: 260, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "rgba(16,16,24,.86)", borderRadius: 28, padding: "18px 34px", display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: size * 0.27, maxWidth: 900, transform: `scale(${0.86 + 0.14 * k})` }}>
        {p.map((w, i) => <span key={i} style={{ fontFamily: sans, fontWeight: 800, fontSize: size, lineHeight: indic ? 1.4 : 1.2, color: w.hot || (now >= w.t - 0.04 && now < (p[i + 1]?.t ?? w.e + 0.4) - 0.04) ? hot : "#fff" }}>{w.w}</span>)}
      </div>
    </div>
  );
};

export const anyReel = (r: AnyReel): ReelDef => {
  const Reel: React.FC<ReelProps> = ({ noMusic, showSafeZone }) => {
    const file = useFile(), b = useBrand(), fr = useCurrentFrame(), { sans } = useType(r.handle ?? "");
    return (
      <AbsoluteFill style={{ background: "#0B0B12" }}>
        {r.scenes.map((s, i) => (
          <Sequence key={i} from={f(s.from)} durationInFrames={Math.min(f(r.total), f(s.to + (i + 1 === r.scenes.length ? 0.5 : TAIL))) - f(s.from)} name={`${i + 1} ${s.type}`}><SceneView s={s} i={i} reel={r} /></Sequence>
        ))}
        <Sequence durationInFrames={r.frames} layout="none">
          {r.words.length > 0 && <Captions reel={r} />}
          {r.handle && <div style={{ position: "absolute", top: 150, left: 0, right: 0, textAlign: "center" }}><span style={{ fontFamily: sans, fontWeight: 700, fontSize: 32, color: "#fff", background: "rgba(16,16,24,.55)", padding: "8px 24px", borderRadius: 99 }}>{r.handle}</span></div>}
          {r.progress && <div style={{ position: "absolute", top: 0, left: 0, height: 12, width: `${(fr / r.frames) * 100}%`, background: b.colors.accent }} />}
        </Sequence>
        {r.end && <Sequence from={r.frames} name="end card"><End story={{ end: r.end }} /></Sequence>}
        {r.voice && <Sequence from={f(r.voiceAt ?? 0)} layout="none"><Audio src={file(r.voice)} /></Sequence>}
        <Audio src={file("sfx.wav")} volume={0.7} />
        {!noMusic && <Audio src={file("music.wav")} volume={r.words.length ? 0.5 : 0.85} />}
        <SafeZoneGuide show={showSafeZone} />
      </AbsoluteFill>
    );
  };
  return defineReel({ brand: r.brand, duration: r.total, cover: r.cover, title: "Reel", component: Reel });
};
