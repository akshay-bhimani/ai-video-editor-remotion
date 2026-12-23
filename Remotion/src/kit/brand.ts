import { createContext, useContext } from "react";

/** One client's look, read from ../Brands/<client>/brand.yaml by scripts/sync.mjs. */
export type Brand = {
  id: string;
  name: string;
  tagline: string;
  cta: string;
  phone: string;
  website: string;
  address: string;
  hashtags: string;
  colors: { primary: string; secondary: string; accent: string; dark: string; light: string };
  /** Google font for headlines/captions (brand.yaml remotion.font) */
  font: string;
  /** Google font for elegant accent words (brand.yaml remotion.accent_font) */
  accentFont: string;
  /** "Area · City" style location line */
  location: string;
  /** neighbourhoods served, shown as pills on the end card */
  areas: string[];
  /** small line under the logo on the end card (doctor name, credentials ...) */
  subline: string;
  /** staticFile() paths, or null */
  logo: string | null;
  logoLight: string | null;
  mark: string | null;
};

export const BrandContext = createContext<Brand | null>(null);

export const useBrand = (): Brand => {
  const b = useContext(BrandContext);
  if (!b) throw new Error("useBrand() used outside a reel. Wrap the component with defineReel().");
  return b;
};

/** rgba() from a #hex colour */
export const alpha = (hex: string, a: number) => {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${a})`;
};

/** white or near-black text, whichever reads better on this colour */
export const textOn = (hex: string) => {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6 ? "#111111" : "#FFFFFF";
};
