import { loadFont as anton } from "@remotion/google-fonts/Anton";
import { loadFont as bebas } from "@remotion/google-fonts/BebasNeue";
import { loadFont as dmSerif } from "@remotion/google-fonts/DMSerifDisplay";
import { loadFont as inter } from "@remotion/google-fonts/Inter";
import { loadFont as instrument } from "@remotion/google-fonts/InstrumentSerif";
import { loadFont as montserrat } from "@remotion/google-fonts/Montserrat";
import { loadFont as outfit } from "@remotion/google-fonts/Outfit";
import { loadFont as jakarta } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as playfair } from "@remotion/google-fonts/PlayfairDisplay";
import { loadFont as poppins } from "@remotion/google-fonts/Poppins";
import { loadFont as notoDeva } from "@remotion/google-fonts/NotoSansDevanagari";
import { loadFont as notoGuj } from "@remotion/google-fonts/NotoSansGujarati";

// Fonts a brand.yaml can name under remotion.font / remotion.accent_font.
// Only the fonts a reel actually uses are downloaded. To add one, import it here.
const LOADERS: Record<string, () => { fontFamily: string }> = {
  poppins: () => poppins("normal", { weights: ["500", "600", "700", "800", "900"], subsets: ["latin"] }),
  montserrat: () => montserrat("normal", { weights: ["500", "600", "700", "800", "900"], subsets: ["latin"] }),
  inter: () => inter("normal", { weights: ["500", "600", "700", "800", "900"], subsets: ["latin"] }),
  outfit: () => outfit("normal", { weights: ["500", "600", "700", "800", "900"], subsets: ["latin"] }),
  "plus jakarta sans": () => jakarta("normal", { weights: ["500", "600", "700", "800"], subsets: ["latin"] }),
  anton: () => anton("normal", { weights: ["400"], subsets: ["latin"] }),
  "bebas neue": () => bebas("normal", { weights: ["400"], subsets: ["latin"] }),
  "instrument serif": () => instrument("italic", { subsets: ["latin"] }),
  "playfair display": () => playfair("italic", { weights: ["600", "700"], subsets: ["latin"] }),
  "dm serif display": () => dmSerif("italic", { subsets: ["latin"] }),
  "noto sans devanagari": () => notoDeva("normal", { weights: ["600", "700", "800"], subsets: ["devanagari", "latin"] }),
  "noto sans gujarati": () => notoGuj("normal", { weights: ["600", "700", "800"], subsets: ["gujarati", "latin"] }),
};

const cache: Record<string, string> = {};

/** CSS font-family for a Google font named in brand.yaml (falls back to Poppins). */
export const fontFamily = (name: string): string => {
  const key = (name || "poppins").toLowerCase();
  if (!cache[key]) {
    const load = LOADERS[key] ?? LOADERS.poppins;
    cache[key] = load().fontFamily;
  }
  return cache[key];
};

export const SUPPORTED_FONTS = Object.keys(LOADERS);
