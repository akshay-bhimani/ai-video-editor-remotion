// Quick QA stills: node scripts/stills.mjs <client> <reel> <out dir> <sec,sec,...> [--sync]   (bundles once, renders in-process)
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderStill, openBrowser } from "@remotion/renderer";
import { WS, syncAll } from "./sync.mjs";
const [client, reel, out, times] = process.argv.slice(2);
syncAll({ client, reel });
const serveUrl = await bundle({ entryPoint: path.join(WS, "src/index.ts") });
const b = await openBrowser("chrome");
const comp = await selectComposition({ serveUrl, id: `${client}--${reel}`, inputProps: {}, puppeteerInstance: b });
const q = times.split(",");
await Promise.all([0, 1, 2, 3].map(async () => {
  while (q.length) { const t = q.shift(); await renderStill({ serveUrl, composition: comp, frame: Math.min(comp.durationInFrames - 1, Math.round(t * 30)), output: path.join(out, `s${t}.jpg`), imageFormat: "jpeg", scale: 0.4, puppeteerInstance: b, inputProps: {} }); }
}));
await b.close({ silent: true });
console.log("stills ok");
