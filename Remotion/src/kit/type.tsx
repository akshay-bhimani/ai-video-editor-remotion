import { useBrand } from "./brand";
import { fontFamily } from "./fonts";

/** Hindi (Devanagari) or Gujarati letters */
export const INDIC = /[\u0900-\u0AFF]/;

export const mix = (a: string, b: string, k: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v * (1 - k) + y[i] * k).toString(16).padStart(2, "0")).join("");
};

/** Brand fonts with Gujarati / Devanagari letters added (loaded only when the text needs them) */
export const useType = (text = "") => {
  const b = useBrand();
  const extra = (/[\u0A80-\u0AFF]/.test(text) ? `, ${fontFamily("Noto Sans Gujarati")}` : "") + (/[\u0900-\u097F]/.test(text) ? `, ${fontFamily("Noto Sans Devanagari")}` : "");
  return { sans: fontFamily(b.font) + extra, serif: fontFamily(b.accentFont) + extra };
};

/** estimated text width in em, so any word fits the frame */
export const em = (t: string) => [...t].reduce((a, c) => a + (/[\u0300-\u036f\u0941-\u0948\u094D\u0AC1-\u0AC8\u0ACD\u0902\u0A82\uFE0F\u200D]/.test(c) ? 0 : INDIC.test(c) ? 0.66 : /\p{Extended_Pictographic}/u.test(c) ? 1.35 : /[I1.,:'!|l ]/.test(c) ? 0.34 : /[MW%@]/.test(c) ? 0.98 : /[a-z]/.test(c) ? 0.56 : 0.7), 0);

/** biggest font size at which the text wraps inside width x height */
export const fitBlock = (text: string, width: number, height: number, max: number, lh = 1.1) => {
  for (let size = max; size > 28; size -= 2) {
    let lines = 0, ok = true;
    for (const para of text.split("\n")) {
      let x = 0; lines++;
      for (const w of para.split(/\s+/)) {
        const n = em(w) * size * 1.1;
        if (n > width) ok = false;
        if (x && x + n + size * 0.27 > width) { lines++; x = n; } else x += (x ? size * 0.27 : 0) + n;
      }
    }
    if (ok && lines * size * lh <= height) return size;
  }
  return 28;
};
