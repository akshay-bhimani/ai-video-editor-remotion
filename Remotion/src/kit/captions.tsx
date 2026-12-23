import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { createTikTokStyleCaptions, type Caption } from "@remotion/captions";
import { useBrand, textOn } from "./brand";
import { fontFamily } from "./fonts";
import { useFile } from "./reel";
import { At, f } from "./time";

/** Fallback when there is no .words.json: script lines with their start/end (VO seconds). "|" = new page. */
export type ScriptLine = { s: number; e: number; text: string };

type Word = { w: string; s: number; e: number };
type Page = { words: Word[]; s: number; e: number };

/** Loads Raw/<client>/<reel>/<name>.words.json (made by scripts/words.py from the voice-over). */
export const useWords = (src: string | undefined): Caption[] | null => {
  const file = useFile();
  const [words, setWords] = useState<Caption[] | null>(null);
  const [handle] = useState(() => (src ? delayRender(`words ${src}`) : null));
  useEffect(() => {
    if (!src || handle === null) return;
    fetch(file(src))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        setWords(j);
        continueRender(handle);
      })
      .catch((e) => cancelRender(e));
  }, [src, handle]);
  return words;
};

const fromWords = (words: Caption[], maxMs: number): Page[] =>
  createTikTokStyleCaptions({ captions: words, combineTokensWithinMilliseconds: maxMs }).pages.map((p) => {
    const ws = p.tokens.map((t) => ({ w: t.text.trim(), s: t.fromMs / 1000, e: t.toMs / 1000 })).filter((x) => x.w);
    return { words: ws, s: p.startMs / 1000, e: (p.startMs + p.durationMs) / 1000 };
  });

const fromScript = (lines: ScriptLine[]): Page[] => {
  const pages: Page[] = [];
  for (const seg of lines) {
    const groups = seg.text.split("|").map((x) => x.trim().split(/\s+/));
    const total = groups.flat().reduce((a, w) => a + w.length + 1, 0);
    let t = seg.s;
    for (const grp of groups) {
      const words = grp.map((w) => {
        const d = ((w.length + 1) / total) * (seg.e - seg.s);
        const word = { w, s: t, e: t + d };
        t += d;
        return word;
      });
      pages.push({ words, s: words[0].s, e: words[words.length - 1].e });
    }
  }
  return pages;
};

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export type CaptionsProps = {
  /** "vo.words.json" (preferred) */
  words?: string;
  /** or script lines with timings, if there is no words file */
  script?: ScriptLine[];
  /** reel second the voice-over starts at */
  offset?: number;
  /** words shown in the accent colour */
  highlight?: string[];
  /** VO-second ranges with no captions (while a big graphic is on screen) */
  hide?: [number, number][];
  /** top of the caption block in px (default 1080, inside the safe zone) */
  y?: number;
  size?: number;
  uppercase?: boolean;
  /** how many ms of speech one page may hold (word-file captions only) */
  pageMs?: number;
  /** spelling fixes for words Whisper got wrong, e.g. { smyle: "Smile" } (keys ignore case and punctuation) */
  fix?: Record<string, string>;
};

/** Word-by-word "karaoke" captions: each word pops in, the spoken word gets a brand-colour pill. */
export const Captions: React.FC<CaptionsProps> = ({ words: wordsSrc, script, offset = 0, highlight = [], hide = [], y = 1080, size = 84, uppercase = true, pageMs = 1100, fix }) => {
  const loaded = useWords(wordsSrc);
  const words = useMemo(() => {
    if (!loaded || !fix) return loaded;
    const map = Object.fromEntries(Object.entries(fix).map(([k, v]) => [norm(k), v]));
    return loaded.map((c) => {
      const to = map[norm(c.text)];
      if (!to) return c;
      const tail = c.text.trim().match(/[^\p{L}\p{N}]+$/u)?.[0] ?? "";
      return { ...c, text: ` ${to}${tail}` };
    });
  }, [loaded, fix]);
  const pages = useMemo(() => {
    const raw = words?.length ? fromWords(words, pageMs) : script ? fromScript(script) : [];
    const visible = raw.filter((p) => !hide.some(([a, b]) => p.s < b && p.e > a));
    // each page stays until the next one starts (max 0.35 s after its last word)
    return visible.map((p, i) => ({ ...p, e: Math.min(p.e + 0.35, i + 1 < visible.length ? visible[i + 1].s : p.e + 0.35) }));
  }, [words, script, pageMs, hide]);
  const hi = useMemo(() => new Set(highlight.map(norm)), [highlight]);
  return (
    <>
      {pages.map((p, i) => (
        <At key={i} from={p.s + offset} to={p.e + offset} name={`caption: ${p.words.map((w) => w.w).join(" ")}`}>
          <CaptionPage page={p} hi={hi} y={y} size={size} uppercase={uppercase} />
        </At>
      ))}
    </>
  );
};

const CaptionPage: React.FC<{ page: Page; hi: Set<string>; y: number; size: number; uppercase: boolean }> = ({ page, hi, y, size, uppercase }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = useBrand();
  const font = fontFamily(b.font);
  const t = frame / fps + page.s;
  const exit = interpolate(frame, [f(page.e - page.s) - 4, f(page.e - page.s)], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", top: y }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "6px 22px", maxWidth: 900, opacity: exit }}>
        {page.words.map((wd, i) => {
          const local = (t - wd.s) * fps;
          const pop = spring({ frame: local, fps, config: { damping: 12, stiffness: 220, mass: 0.6 } });
          const active = t >= wd.s && t < wd.e + 0.05;
          const isHi = hi.has(norm(wd.w));
          const pill = isHi ? b.colors.light : b.colors.dark;
          return (
            <span
              key={i}
              style={{
                fontFamily: font,
                fontWeight: 800,
                fontSize: size,
                lineHeight: 1.12,
                letterSpacing: -1,
                textTransform: uppercase ? "uppercase" : "none",
                color: active ? (isHi ? b.colors.primary : textOn(pill)) : isHi ? b.colors.primary : "white",
                opacity: local >= -1 ? 1 : 0,
                transform: `translateY(${(1 - pop) * 40}px) scale(${0.7 + pop * 0.3 + (active ? 0.08 : 0)})`,
                display: "inline-block",
                padding: "0 10px",
                borderRadius: 14,
                backgroundColor: active ? pill : "transparent",
                textShadow: active ? "none" : "0 4px 18px rgba(0,0,0,0.55), 0 2px 0 rgba(0,0,0,0.35)",
              }}
            >
              {wd.w}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
