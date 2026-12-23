// Example: a promo made only by filling in the promo spec (no timeline code).
// Copy this file to src/projects/<client>/<reel>.tsx and change the brand, hook, shots and beats.
// The two demo shots are colour patterns; put your own clips in Raw/<client>/<reel>/.
import { promoReel } from "../../templates/promo";

export default promoReel({
  brand: "demo-clinic",
  title: "Quick promo (template example)",
  hook: "Your new *smile* starts here",
  location: false,
  shots: [
    { src: "01.mp4", dur: 2.6, zoom: [1, 1.1], enter: "cut" },
    { src: "02.mp4", dur: 2.2 },
    { src: "01.mp4", dur: 2.2, from: 1 },
  ],
  beats: [
    { at: 2.6, to: 4.8, type: "bullets", items: [{ label: "Modern equipment", at: 0.2 }, { label: "Same-day visits", at: 1 }] },
    { at: 4.8, to: 7, type: "bigword", small: "Smile", big: "Confidently.", tone: "light" },
  ],
  endCard: { seconds: 3, headline: "Book your visit *today*" },
});
