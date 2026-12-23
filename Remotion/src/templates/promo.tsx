import React from "react";
import { AbsoluteFill } from "remotion";
import {
  At, BigWord, BulletStack, Captions, EndCard, Finish, HookTitle, LocationChip, LogoBug, Music, ProgressBar,
  RatingChip, SafeZoneGuide, Sfx, Shade, Shots, StatCounter, VoiceOver, cutTimes, defineReel, totalDur,
  type CaptionsProps, type ReelDef, type ReelProps, type Shot,
} from "../kit";

/**
 * Quick promo reel without writing a timeline: fill in this spec.
 *
 *   hook  ->  shots with optional beats  ->  end card
 */
export type PromoSpec = {
  brand: string;
  title?: string;
  /** scroll-stopper for the first shot. *word* = brand colour. */
  hook: string;
  /** footage in order (see Shot in kit/media.tsx) */
  shots: Shot[];
  /** on-screen beats over the footage, timed in reel seconds */
  beats?: Beat[];
  /** show the location chip during the hook (brand.yaml remotion.location) */
  location?: boolean;
  logoBug?: boolean;
  voiceOver?: { src: string; offset?: number; captions?: Omit<CaptionsProps, "offset"> };
  music?: { src: string; volume?: number; startFrom?: number };
  whoosh?: boolean;
  endCard?: { seconds?: number; headline?: string; button?: string; showWebsite?: boolean };
  /** colour grade for every shot (CSS filter) */
  grade?: string;
};

export type Beat =
  | { at: number; to: number; type: "bullets"; items: { label: string; at: number }[] }
  | { at: number; to: number; type: "bigword"; small: string; big: string; tone?: "light" | "primary" }
  | { at: number; to: number; type: "stat"; value: number; label: string; suffix?: string; prefix?: string }
  | { at: number; to: number; type: "rating"; rating?: string; label?: string }
  | { at: number; to: number; type: "text"; text: string; y?: number };

export const promoReel = (spec: PromoSpec): ReelDef => {
  const body = totalDur(spec.shots);
  const endSec = spec.endCard?.seconds ?? 3;
  const duration = body + endSec;
  const firstShot = spec.shots[0]?.dur ?? 2.5;

  const Component: React.FC<ReelProps> = ({ noMusic, showSafeZone }) => (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      <Shots shots={spec.shots} grade={spec.grade} />
      <At from={0} to={body}>
        <Shade />
        <Finish />
      </At>

      <At from={0} to={Math.min(firstShot, 3)} name="hook">
        <HookTitle text={spec.hook} />
      </At>
      {spec.location !== false && (
        <At from={0} to={firstShot} name="location">
          <LocationChip />
        </At>
      )}
      {spec.logoBug !== false && (
        <At from={firstShot} to={body} name="logo bug">
          <LogoBug />
        </At>
      )}

      {(spec.beats ?? []).map((b, i) => (
        <At key={i} from={b.at} to={b.to} name={`beat: ${b.type}`}>
          {b.type === "bullets" && <BulletStack items={b.items} />}
          {b.type === "bigword" && <BigWord small={b.small} big={b.big} tone={b.tone} />}
          {b.type === "stat" && <StatCounter value={b.value} label={b.label} suffix={b.suffix} prefix={b.prefix} />}
          {b.type === "rating" && <RatingChip rating={b.rating} label={b.label} />}
          {b.type === "text" && <HookTitle text={b.text} y={b.y ?? 1000} size={92} />}
        </At>
      ))}

      {spec.voiceOver?.captions && <Captions {...spec.voiceOver.captions} offset={spec.voiceOver.offset ?? 0} />}

      <At from={body} to={duration} name="end card">
        <EndCard headline={spec.endCard?.headline} button={spec.endCard?.button} showWebsite={spec.endCard?.showWebsite} />
      </At>
      <ProgressBar />
      <SafeZoneGuide show={showSafeZone} />

      {spec.voiceOver && <VoiceOver src={spec.voiceOver.src} offset={spec.voiceOver.offset} />}
      {spec.music && <Music src={spec.music.src} volume={spec.music.volume ?? (spec.voiceOver ? 0.16 : 0.5)} startFrom={spec.music.startFrom} off={noMusic} />}
      {spec.whoosh !== false && <Sfx at={[...cutTimes(spec.shots), body]} />}
    </AbsoluteFill>
  );

  return defineReel({ brand: spec.brand, duration, component: Component, title: spec.title, cover: Math.min(1.2, firstShot / 2) });
};
