import React from "react";
import { AbsoluteFill, Easing, Img, OffthreadVideo, Sequence, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand, alpha } from "./brand";
import { useFile } from "./reel";
import { At, f, SAFE } from "./time";

export type Shot = {
  /** media path, see useFile(): "01.mp4", "_shared/clips/a.mp4", ... */
  src: string;
  /** seconds on screen */
  dur: number;
  /** video only: start this many seconds into the clip */
  from?: number;
  /** slow push [start, end] scale, default [1, 1.08]. Use [1.1, 1] for a pull-out. */
  zoom?: [number, number];
  /** CSS transform-origin for the zoom, e.g. "50% 30%" to keep a face in frame */
  origin?: string;
  /** "punch" (zoom-blur in, default) | "cut" (hard cut) | "fade" */
  enter?: "punch" | "cut" | "fade";
  /** CSS filter for this shot, added to the reel grade */
  filter?: string;
  /** keep the clip's own sound (0..1). Default muted. */
  volume?: number;
};

const isVideo = (p: string) => /\.(mp4|mov|m4v|webm)$/i.test(p);

/** One full-screen video or photo with the "trending" punch-in, slow push and optional grade. */
export const ShotLayer: React.FC<{ shot: Shot; grade?: string }> = ({ shot, grade = "saturate(1.08) contrast(1.04)" }) => {
  const frame = useCurrentFrame();
  const file = useFile();
  const dur = f(shot.dur);
  const enter = shot.enter ?? "punch";
  const punch = enter === "punch" ? interpolate(frame, [0, 7], [1.18, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }) : 1;
  const blur = enter === "punch" ? interpolate(frame, [0, 6], [14, 0], { extrapolateRight: "clamp" }) : 0;
  const fade = enter === "fade" ? interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" }) : 1;
  const drift = interpolate(frame, [0, dur], shot.zoom ?? [1, 1.08], { extrapolateRight: "clamp" });
  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: `scale(${punch * drift})`,
    transformOrigin: shot.origin ?? "50% 50%",
    filter: `blur(${blur}px) ${grade} ${shot.filter ?? ""}`,
    opacity: fade,
  };
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {isVideo(shot.src) ? (
        <OffthreadVideo
          src={file(shot.src)}
          startFrom={f(shot.from ?? 0)}
          muted={!shot.volume}
          volume={shot.volume ?? 0}
          style={style}
        />
      ) : (
        <Img src={file(shot.src)} style={style} />
      )}
    </AbsoluteFill>
  );
};

/** Shots back to back from `start` seconds. Returns nothing else: use cutTimes() for flashes/whooshes. */
export const Shots: React.FC<{ shots: Shot[]; start?: number; grade?: string; flash?: boolean }> = ({ shots, start = 0, grade, flash = true }) => {
  let t = start;
  return (
    <>
      {shots.map((s, i) => {
        const from = t;
        t += s.dur;
        return (
          <React.Fragment key={i}>
            <Sequence from={f(from)} durationInFrames={f(t) - f(from)} name={`shot ${i + 1}: ${s.src}`}>
              <ShotLayer shot={s} grade={grade} />
            </Sequence>
            {flash && i > 0 && (s.enter ?? "punch") === "punch" && (
              <At from={from} to={from + 0.25} name="flash">
                <Flash />
              </At>
            )}
          </React.Fragment>
        );
      })}
    </>
  );
};

/** start time (s) of every shot after the first, for whooshes */
export const cutTimes = (shots: Shot[], start = 0) => {
  const out: number[] = [];
  let t = start;
  shots.forEach((s, i) => {
    if (i > 0) out.push(t);
    t += s.dur;
  });
  return out;
};
export const totalDur = (shots: Shot[]) => shots.reduce((a, s) => a + s.dur, 0);

/** quick white flash on a cut */
export const Flash: React.FC<{ color?: string }> = ({ color = "white" }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, 2, 6], [0.55, 0.3, 0], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ backgroundColor: color, opacity: o }} />;
};

/** top + bottom gradient so text reads on bright footage. Tinted with the brand's dark colour. */
export const Shade: React.FC<{ strength?: number }> = ({ strength = 1 }) => {
  const b = useBrand();
  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(180deg, rgba(0,0,0,${0.38 * strength}) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 45%, ${alpha(b.colors.dark, 0.55 * strength)} 78%, ${alpha(b.colors.dark, 0.68 * strength)} 100%)`,
      }}
    />
  );
};

/** soft vignette + very light film grain: makes phone footage feel more "produced" */
export const Finish: React.FC<{ grain?: number; vignette?: number }> = ({ grain = 0.05, vignette = 0.35 }) => {
  const frame = useCurrentFrame();
  const seed = frame % 8;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,${vignette}) 100%)` }} />
      {grain > 0 && (
        <svg width="100%" height="100%" style={{ position: "absolute", opacity: grain, mixBlendMode: "overlay" }}>
          <filter id={`g${seed}`}>
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#g${seed})`} />
        </svg>
      )}
    </AbsoluteFill>
  );
};

/** thin progress bar at the top: keeps people watching to the end */
export const ProgressBar: React.FC<{ color?: string; height?: number }> = ({ color, height = 10 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const b = useBrand();
  return (
    <div style={{ position: "absolute", top: 0, left: 0, height, width: `${(frame / durationInFrames) * 100}%`, background: color ?? b.colors.primary }} />
  );
};

/** red guide lines for the Reels UI (only drawn when showSafeZone is on in Studio) */
export const SafeZoneGuide: React.FC<{ show?: boolean }> = ({ show }) =>
  show ? (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: SAFE.left, top: SAFE.top, width: SAFE.right - SAFE.left, height: SAFE.bottom - SAFE.top, outline: "4px dashed rgba(255,0,0,0.8)" }} />
      <div style={{ position: "absolute", right: 0, top: 900, width: 130, height: 700, background: "rgba(255,0,0,0.18)" }} />
    </AbsoluteFill>
  ) : null;
