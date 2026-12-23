import React from "react";
import { Audio, Sequence, interpolate, useVideoConfig } from "remotion";
import { useFile } from "./reel";
import { f } from "./time";

/** Voice-over starting at `offset` seconds. */
export const VoiceOver: React.FC<{ src: string; offset?: number; volume?: number }> = ({ src, offset = 0, volume = 1 }) => {
  const file = useFile();
  return (
    <Sequence from={f(offset)} name="voice-over">
      <Audio src={file(src)} volume={volume} />
    </Sequence>
  );
};

/** Music bed with fade in/out. Hidden when the reel is rendered with noMusic (trending-audio variant). */
export const Music: React.FC<{ src: string; volume?: number; fadeIn?: number; fadeOut?: number; startFrom?: number; off?: boolean }> = ({ src, volume = 0.16, fadeIn = 0.3, fadeOut = 1.2, startFrom = 0, off }) => {
  const file = useFile();
  const { durationInFrames } = useVideoConfig();
  if (off) return null;
  return (
    <Audio
      name="music"
      src={file(src)}
      startFrom={f(startFrom)}
      volume={(fr) =>
        interpolate(fr, [0, f(fadeIn), durationInFrames - f(fadeOut), durationInFrames], [0, volume, volume, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
      }
    />
  );
};

/** One sound effect per time. Whooshes start 0.2 s early so the peak lands on the cut. Shared files live in public/sfx. */
export const Sfx: React.FC<{ src?: string; at: number[]; volume?: number; lead?: number }> = ({ src = "sfx/whoosh.mp3", at, volume = 0.35, lead = 0.2 }) => {
  const file = useFile();
  return (
    <>
      {at.map((t, i) => (
        <Sequence key={i} from={Math.max(0, f(t - lead))} durationInFrames={f(1.5)} name={`sfx ${src}`}>
          <Audio src={file(src)} volume={volume} />
        </Sequence>
      ))}
    </>
  );
};
