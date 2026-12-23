import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, textOn, useBrand } from "./brand";
import { fontFamily } from "./fonts";
import { CheckIcon, PinIcon, StarIcon } from "./icons";
import { useIn } from "./time";

const useFonts = () => {
  const b = useBrand();
  return { head: fontFamily(b.font), accent: fontFamily(b.accentFont) };
};

/* ------------------------------------------------------------------ hook title */
/**
 * The scroll-stopper for the first 2-3 seconds. Words slam in one by one.
 * Words wrapped in *stars* get the brand colour, e.g. "Teeth hurt with *cold* drinks?"
 */
export const HookTitle: React.FC<{ text: string; y?: number; size?: number; stagger?: number; box?: boolean }> = ({ text, y = 520, size = 112, stagger = 4, box = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  const { head } = useFonts();
  const words = text.split(/\s+/);
  return (
    <AbsoluteFill style={{ alignItems: "center", top: y }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 26px", maxWidth: 940 }}>
        {words.map((raw, i) => {
          // "*word*" or "*word*?" -> brand colour (punctuation after the stars stays)
          const m = raw.match(/^\*(.+)\*([^\p{L}\p{N}]*)$/u);
          const hot = !!m;
          const w = m ? m[1] + m[2] : raw;
          const p = spring({ frame: frame - i * stagger, fps, config: { damping: 11, stiffness: 240, mass: 0.6 } });
          return (
            <span
              key={i}
              style={{
                fontFamily: head,
                fontWeight: 900,
                fontSize: size,
                lineHeight: 1.06,
                letterSpacing: -2,
                textTransform: "uppercase",
                color: hot ? textOn(b.colors.primary) : "white",
                background: hot && box ? b.colors.primary : "transparent",
                padding: hot && box ? "0 18px" : 0,
                borderRadius: 18,
                display: "inline-block",
                opacity: Math.min(1, p * 1.6),
                transform: `scale(${2 - p}) translateY(${(1 - p) * 30}px)`,
                filter: `blur(${(1 - Math.min(1, p)) * 10}px)`,
                textShadow: hot && box ? "none" : "0 8px 30px rgba(0,0,0,0.55)",
              }}
            >
              {w}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ chips */
export const Chip: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => {
  const b = useBrand();
  const { head } = useFonts();
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "16px 30px",
        borderRadius: 999,
        background: "rgba(255,255,255,0.9)",
        boxShadow: "0 12px 40px rgba(0,0,0,0.25)",
        fontFamily: head,
        fontWeight: 700,
        fontSize: 38,
        color: b.colors.dark,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** "📍 Area · City" pill dropping in from the top */
export const LocationChip: React.FC<{ text?: string; y?: number }> = ({ text, y = 250 }) => {
  const b = useBrand();
  const p = useIn(6);
  return (
    <AbsoluteFill style={{ alignItems: "center", top: y }}>
      <Chip style={{ transform: `translateY(${(1 - p) * -80}px)`, opacity: p }}>
        <PinIcon color={b.colors.primary} /> {text ?? b.location}
      </Chip>
    </AbsoluteFill>
  );
};

/** Google-review style rating chip */
export const RatingChip: React.FC<{ rating?: string; label?: string; y?: number }> = ({ rating = "4.9", label = "Google reviews", y = 250 }) => {
  const p = useIn(4);
  return (
    <AbsoluteFill style={{ alignItems: "center", top: y }}>
      <Chip style={{ transform: `scale(${0.6 + 0.4 * p})`, opacity: p }}>
        {[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} size={40} />)}
        <span style={{ marginLeft: 6 }}>{rating}</span>
        <span style={{ fontWeight: 500, opacity: 0.75 }}>{label}</span>
      </Chip>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ logo */
/** Logo on a white card with a light sweep. logoHeight > card height crops the logo file's empty margins. */
export const LogoReveal: React.FC<{ y?: number; width?: number; height?: number; logoHeight?: number }> = ({ y = 300, width = 820, height = 330, logoHeight = 461 }) => {
  const frame = useCurrentFrame();
  const b = useBrand();
  const p = useIn(4, 11);
  const sweep = interpolate(frame, [10, 30], [-120, 120], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (!b.logo) return null;
  return (
    <AbsoluteFill style={{ alignItems: "center", top: y }}>
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          width,
          height,
          borderRadius: 40,
          background: "rgba(255,255,255,0.95)",
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
          transform: `scale(${0.6 + 0.4 * p}) rotate(${(1 - p) * -6}deg)`,
          opacity: p,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Img src={staticFile(b.logo)} style={{ width, height: logoHeight, objectFit: "contain", flexShrink: 0 }} />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.85) 50%, transparent 60%)",
            transform: `translateX(${sweep}%)`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

/** small logo bug in a corner for the whole reel */
export const LogoBug: React.FC<{ corner?: "top-right" | "top-left"; width?: number }> = ({ corner = "top-right", width = 210 }) => {
  const b = useBrand();
  const p = useIn(10, 16);
  const src = b.logoLight ?? b.logo;
  if (!src) return null;
  return (
    <div
      style={{
        position: "absolute",
        top: 120,
        [corner === "top-right" ? "right" : "left"]: 60,
        width,
        padding: b.logoLight ? 0 : "12px 18px",
        borderRadius: 18,
        background: b.logoLight ? "transparent" : "rgba(255,255,255,0.88)",
        opacity: p * 0.95,
      }}
    >
      <Img src={staticFile(src)} style={{ width: "100%", objectFit: "contain" }} />
    </div>
  );
};

/* ------------------------------------------------------------------ stamps / bullets */
/** Big tilted "✓ SPOTLESS" stamp that slams in */
export const Stamp: React.FC<{ label: string; delay?: number; y: number; tilt?: number; variant?: "primary" | "dark" }> = ({ label, delay = 0, y, tilt = -3, variant = "primary" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  const { head } = useFonts();
  const p = spring({ frame: frame - delay, fps, config: { damping: 9, stiffness: 260, mass: 0.6 } });
  if (frame < delay) return null;
  const bg = variant === "primary" ? b.colors.primary : b.colors.dark;
  const other = variant === "primary" ? b.colors.dark : b.colors.primary;
  return (
    <div style={{ position: "absolute", top: y, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 22,
          padding: "22px 46px 22px 26px",
          borderRadius: 30,
          background: bg,
          color: textOn(bg),
          fontFamily: head,
          fontWeight: 900,
          fontSize: 92,
          letterSpacing: 2,
          boxShadow: "0 18px 50px rgba(0,0,0,0.35)",
          transform: `scale(${2.2 - 1.2 * p}) rotate(${tilt}deg)`,
          opacity: Math.min(1, p * 1.5),
        }}
      >
        <CheckIcon size={92} bg={other} color={textOn(other)} />
        {label}
      </div>
    </div>
  );
};

/** Bullet pills that slide in one by one; the newest one is highlighted. at = seconds into this sequence. */
export const BulletStack: React.FC<{ items: { label: string; at: number }[]; y?: number; size?: number }> = ({ items, y = 1010, size = 60 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  const { head } = useFonts();
  return (
    <AbsoluteFill style={{ top: y, alignItems: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 22, alignItems: "center" }}>
        {items.map((s, i) => {
          const d = Math.round(s.at * fps);
          const p = spring({ frame: frame - d, fps, config: { damping: 12, stiffness: 200, mass: 0.6 } });
          const latest = i === items.length - 1 || frame < Math.round(items[i + 1].at * fps);
          const bg = latest ? b.colors.primary : "rgba(255,255,255,0.93)";
          return (
            <div
              key={s.label}
              style={{
                opacity: frame >= d ? p : 0,
                transform: `translateX(${(1 - p) * (i % 2 ? 500 : -500)}px) scale(${latest ? 1.04 : 0.94})`,
                display: "flex",
                alignItems: "center",
                gap: 20,
                padding: "18px 40px 18px 22px",
                borderRadius: 999,
                background: bg,
                color: latest ? textOn(b.colors.primary) : b.colors.dark,
                fontFamily: head,
                fontWeight: 800,
                fontSize: size,
                boxShadow: "0 14px 40px rgba(0,0,0,0.3)",
              }}
            >
              <CheckIcon size={size + 6} bg={latest ? b.colors.dark : b.colors.primary} color="white" />
              {s.label}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ tech HUD */
/** Corner brackets + label (+ optional scan line) for tech / equipment shots */
export const Hud: React.FC<{ label: string; sub?: string; scanLine?: boolean }> = ({ label, sub, scanLine }) => {
  const frame = useCurrentFrame();
  const b = useBrand();
  const { head } = useFonts();
  const p = useIn(2);
  const c = 90 + (1 - p) * 60;
  const corner = (pos: React.CSSProperties, rot: number) => (
    <div
      style={{
        position: "absolute",
        width: c,
        height: c,
        borderTop: `8px solid ${b.colors.primary}`,
        borderLeft: `8px solid ${b.colors.primary}`,
        borderRadius: "18px 0 0 0",
        transform: `rotate(${rot}deg)`,
        opacity: p,
        ...pos,
      }}
    />
  );
  const lineY = interpolate(frame % 40, [0, 40], [330, 1500]);
  return (
    <AbsoluteFill>
      {corner({ top: 300, left: 70 }, 0)}
      {corner({ top: 300, right: 70 }, 90)}
      {corner({ top: 1480, right: 70 }, 180)}
      {corner({ top: 1480, left: 70 }, 270)}
      {scanLine && (
        <div
          style={{
            position: "absolute",
            left: 90,
            right: 90,
            top: lineY,
            height: 6,
            borderRadius: 3,
            background: b.colors.primary,
            boxShadow: `0 0 30px 10px ${alpha(b.colors.primary, 0.45)}`,
            opacity: 0.85 * p,
          }}
        />
      )}
      <div style={{ position: "absolute", top: 190, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div
          style={{
            transform: `translateY(${(1 - p) * -60}px)`,
            opacity: p,
            display: "flex",
            alignItems: "center",
            gap: 14,
            padding: "12px 28px",
            borderRadius: 999,
            background: b.colors.dark,
            color: "white",
            fontFamily: head,
            fontWeight: 700,
            fontSize: 34,
            letterSpacing: 3,
          }}
        >
          <span style={{ width: 16, height: 16, borderRadius: 8, background: b.colors.primary, opacity: frame % 20 < 12 ? 1 : 0.3 }} />
          {label}
          {sub && <span style={{ fontWeight: 500, opacity: 0.8, letterSpacing: 1 }}>· {sub}</span>}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ people */
/** Lower-third name card: "LED BY / Dr. Name / credentials". subDelay = frames before the last line appears. */
export const NameCard: React.FC<{ kicker?: string; name: string; sub?: React.ReactNode; subDelay?: number; y?: number }> = ({ kicker = "LED BY", name, sub, subDelay = 12, y = 1060 }) => {
  const frame = useCurrentFrame();
  const b = useBrand();
  const { head } = useFonts();
  const p = useIn(2, 13);
  const bar = interpolate(frame, [6, 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const s = useIn(subDelay);
  return (
    <AbsoluteFill style={{ top: y, alignItems: "flex-start", paddingLeft: 70 }}>
      <div
        style={{
          transform: `translateX(${(1 - p) * -700}px)`,
          background: "white",
          borderRadius: 28,
          padding: "26px 40px 28px 34px",
          boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
          borderLeft: `14px solid ${b.colors.primary}`,
          minWidth: 760,
        }}
      >
        <div style={{ fontFamily: head, fontWeight: 600, fontSize: 30, color: b.colors.primary, letterSpacing: 4 }}>{kicker}</div>
        <div style={{ fontFamily: head, fontWeight: 800, fontSize: 64, color: b.colors.dark, lineHeight: 1.08 }}>{name}</div>
        <div style={{ height: 6, width: 560 * bar, background: b.colors.primary, borderRadius: 3, margin: "14px 0 12px" }} />
        {sub && (
          <div style={{ fontFamily: head, fontWeight: 600, fontSize: 38, color: "#333", opacity: s, transform: `translateY(${(1 - s) * 20}px)` }}>{sub}</div>
        )}
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ big words / numbers */
/** Elegant small word + huge bold word, e.g. "Your / SMILE." */
export const BigWord: React.FC<{ small: string; big: string; tone?: "light" | "primary"; dim?: boolean }> = ({ small, big, tone = "light", dim = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  const { head, accent } = useFonts();
  const color = tone === "primary" ? b.colors.primary : "white";
  const p1 = spring({ frame, fps, config: { damping: 12, stiffness: 200 } });
  const p2 = spring({ frame: frame - 4, fps, config: { damping: 10, stiffness: 180 } });
  const blur = interpolate(frame, [4, 12], [16, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", background: dim ? alpha(b.colors.dark, 0.3) : "transparent" }}>
      <div style={{ textAlign: "center", marginTop: 40 }}>
        <div style={{ fontFamily: accent, fontStyle: "italic", fontSize: 130, color: "white", lineHeight: 1, opacity: p1, transform: `translateY(${(1 - p1) * 40}px)`, textShadow: "0 6px 30px rgba(0,0,0,0.5)" }}>
          {small}
        </div>
        <div
          style={{
            fontFamily: head,
            fontWeight: 900,
            fontSize: Math.min(176, Math.floor(960 / (big.length * 0.74))),
            letterSpacing: -3,
            color,
            lineHeight: 1,
            textTransform: "uppercase",
            transform: `scale(${0.5 + 0.5 * p2})`,
            opacity: Math.min(1, p2 * 1.4),
            filter: `blur(${blur}px)`,
            textShadow: "0 10px 40px rgba(0,0,0,0.45)",
          }}
        >
          {big}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Counting number, e.g. 0 -> 5000 "+ happy smiles" */
export const StatCounter: React.FC<{ value: number; prefix?: string; suffix?: string; label: string; y?: number; seconds?: number }> = ({ value, prefix = "", suffix = "+", label, y = 700, seconds = 1.2 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  const { head } = useFonts();
  const t = interpolate(frame, [4, 4 + seconds * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const p = useIn(0, 12);
  const n = Math.round(value * t).toLocaleString("en-IN");
  return (
    <AbsoluteFill style={{ alignItems: "center", top: y }}>
      <div style={{ textAlign: "center", transform: `scale(${0.7 + 0.3 * p})`, opacity: p }}>
        <div style={{ fontFamily: head, fontWeight: 900, fontSize: 200, lineHeight: 1, color: "white", letterSpacing: -4, textShadow: "0 10px 40px rgba(0,0,0,0.5)" }}>
          {prefix}
          {n}
          <span style={{ color: b.colors.primary }}>{suffix}</span>
        </div>
        <div style={{ marginTop: 10, display: "inline-block", padding: "10px 30px", borderRadius: 999, background: b.colors.dark, color: "white", fontFamily: head, fontWeight: 700, fontSize: 44 }}>
          {label}
        </div>
      </div>
    </AbsoluteFill>
  );
};
