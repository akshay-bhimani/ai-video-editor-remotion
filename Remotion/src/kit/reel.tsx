import React, { createContext, useContext } from "react";
import { staticFile } from "remotion";
import { BRANDS } from "../generated/brands";
import { BrandContext } from "./brand";

/** Props every reel receives (they can be changed in Studio or with --props). */
export type ReelProps = {
  /** drop the music bed (the "_no-music" variant for adding trending audio in Instagram) */
  noMusic?: boolean;
  /** draw the Reels safe-zone guides (Studio only) */
  showSafeZone?: boolean;
};

export type ReelDef = {
  /** folder name in ../Brands */
  brand: string;
  /** length in seconds */
  duration: number;
  component: React.FC<ReelProps>;
  /** second used for the cover/thumbnail .jpg (default 1.5) */
  cover?: number;
  /** one line for the Studio sidebar / notes */
  title?: string;
};

export const defineReel = (def: ReelDef): ReelDef => def;

type ReelInfo = { client: string; reel: string };
export const ReelContext = createContext<ReelInfo>({ client: "", reel: "" });

/**
 * Path of a media file for staticFile():
 *   "01.mp4"          -> Raw/<client>/<reel>/01.mp4
 *   "_shared/a.jpg"   -> Raw/<client>/_shared/a.jpg   (footage reused by several reels)
 *   "sfx/whoosh.mp3"  -> Remotion/public/sfx/whoosh.mp3 (shared sound effects)
 *   "brand:logo"      -> the brand's logo
 */
export const useFile = () => {
  const { client, reel } = useContext(ReelContext);
  return (p: string) => {
    if (p.startsWith("sfx/")) return staticFile(p);
    if (p.startsWith("_shared/")) return staticFile(`reels/${client}/${p}`);
    return staticFile(`reels/${client}/${reel}/${p}`);
  };
};

/** Wraps a reel with its brand + file context. Used by Root.tsx. */
export const withReel = (client: string, reel: string, def: ReelDef): React.FC<ReelProps> => {
  const brand = BRANDS[def.brand];
  const Inner = def.component;
  const Wrapped: React.FC<ReelProps> = (props) => {
    if (!brand) {
      throw new Error(`Brand "${def.brand}" not found. Add Brands/${def.brand}/brand.yaml and run npm run sync.`);
    }
    return (
      <BrandContext.Provider value={brand}>
        <ReelContext.Provider value={{ client, reel }}>
          <Inner {...props} />
        </ReelContext.Provider>
      </BrandContext.Provider>
    );
  };
  return Wrapped;
};
