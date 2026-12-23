import React from "react";
import { Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const FPS = 30;
export const W = 1080;
export const H = 1920;

/** seconds -> frames */
export const f = (s: number) => Math.round(s * FPS);

/** Show children between two times (seconds). Inside, useCurrentFrame() starts at 0. */
export const At: React.FC<{ from: number; to: number; children: React.ReactNode; name?: string }> = ({ from, to, children, name }) => (
  <Sequence from={f(from)} durationInFrames={Math.max(1, f(to) - f(from))} layout="none" name={name}>
    {children}
  </Sequence>
);

/** 0 -> 1 spring that starts `delay` frames into the current sequence */
export const useIn = (delay = 0, damping = 14, stiffness = 180) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, stiffness, mass: 0.7 } });
};

/** Instagram Reels / Shorts safe area (1080x1920): keep text inside it. */
export const SAFE = { top: 220, bottom: 1520, left: 70, right: 960 };
