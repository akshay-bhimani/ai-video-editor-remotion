import React from "react";
import { AbsoluteFill, Img, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { textOn, useBrand } from "./brand";
import { fontFamily } from "./fonts";
import { GlobeIcon, PhoneIcon, PinIcon } from "./icons";

export type EndCardProps = {
  /** logo width in px (default 900) */
  logoWidth?: number;
  /** e.g. "Book your visit *today*" - *word* gets the brand colour. Default: brand cta. */
  headline?: string;
  /** frames before the headline appears (sync it to the voice-over) */
  headlineDelay?: number;
  /** override the button text (default: brand phone, else cta) */
  button?: string;
  showAddress?: boolean;
  showAreas?: boolean;
  showWebsite?: boolean;
};

/** Branded closing card: logo, subline, headline, pulsing call button, address, areas served. */
export const EndCard: React.FC<EndCardProps> = ({ logoWidth = 900, headline, headlineDelay = 10, button, showAddress = true, showAreas = true, showWebsite = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  const head = fontFamily(b.font);
  const accent = fontFamily(b.accentFont);
  const sp = (delay: number, damping = 14, stiffness = 160) => spring({ frame: frame - delay, fps, config: { damping, stiffness } });
  const bg = sp(0, 18, 120);
  const logo = sp(4, 11);
  const hl = sp(headlineDelay, 13);
  const btn = sp(18, 10, 200);
  const info = sp(26);
  const pulse = 1 + 0.035 * Math.sin((frame / fps) * Math.PI * 3);
  const text = headline ?? b.cta;
  const label = button ?? (b.phone || b.cta);
  const parts = text.split(/(\*[^*]+\*)/).filter(Boolean);
  return (
    <AbsoluteFill style={{ background: "white", clipPath: `circle(${bg * 150}% at 50% 50%)`, alignItems: "center", justifyContent: "center", paddingBottom: 140 }}>
      <div style={{ position: "absolute", width: 900, height: 900, borderRadius: "50%", background: b.colors.primary, opacity: 0.1, top: -380, right: -380 }} />
      <div style={{ position: "absolute", width: 800, height: 800, borderRadius: "50%", background: b.colors.dark, opacity: 0.08, bottom: -300, left: -360 }} />

      {b.logo ? (
        <Img src={staticFile(b.logo)} style={{ width: logoWidth, maxHeight: 460, objectFit: "contain", marginBottom: -40, transform: `scale(${0.6 + 0.4 * logo})`, opacity: logo }} />
      ) : (
        <div style={{ fontFamily: head, fontWeight: 900, fontSize: 96, color: b.colors.dark, opacity: logo }}>{b.name}</div>
      )}
      {b.subline && (
        <div style={{ fontFamily: head, fontWeight: 600, fontSize: 36, color: "#444", opacity: logo, marginTop: 10, textAlign: "center", maxWidth: 940 }}>{b.subline}</div>
      )}
      <div style={{ fontFamily: accent, fontStyle: "italic", fontSize: Math.max(64, Math.min(104, Math.floor(2300 / text.replace(/\*/g, "").length))), lineHeight: 1.05, color: b.colors.dark, opacity: hl, transform: `translateY(${(1 - hl) * 30}px)`, marginTop: 50, textAlign: "center", maxWidth: 960 }}>
        {parts.map((p, i) => (p.startsWith("*") ? <span key={i} style={{ color: b.colors.primary, whiteSpace: "nowrap" }}>{p.slice(1, -1)}</span> : <span key={i}>{p}</span>))}
      </div>
      <div
        style={{
          marginTop: 44,
          display: "flex",
          alignItems: "center",
          gap: 20,
          padding: "26px 54px",
          borderRadius: 999,
          background: b.colors.primary,
          color: textOn(b.colors.primary),
          fontFamily: head,
          fontWeight: 800,
          fontSize: 66,
          boxShadow: `0 18px 50px rgba(0,0,0,0.25)`,
          transform: `scale(${btn * pulse})`,
        }}
      >
        {b.phone && !button && <PhoneIcon size={60} color={textOn(b.colors.primary)} />}
        {label}
      </div>
      <div style={{ marginTop: 50, opacity: info, transform: `translateY(${(1 - info) * 30}px)`, textAlign: "center" }}>
        {showAddress && b.address && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, fontFamily: head, fontWeight: 600, fontSize: 38, color: "#333", maxWidth: 960 }}>
            <PinIcon size={44} color={b.colors.primary} /> {b.address}
          </div>
        )}
        {showWebsite && b.website && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, fontFamily: head, fontWeight: 600, fontSize: 38, color: "#333", marginTop: 16 }}>
            <GlobeIcon size={40} color={b.colors.primary} /> {b.website}
          </div>
        )}
        {showAreas && b.areas.length > 0 && (
          <div style={{ marginTop: 26, display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap", maxWidth: 960 }}>
            {b.areas.map((a) => (
              <div key={a} style={{ padding: "10px 26px", borderRadius: 999, border: `3px solid ${b.colors.dark}`, color: b.colors.dark, fontFamily: head, fontWeight: 700, fontSize: 32 }}>
                {a}
              </div>
            ))}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
