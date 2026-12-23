# Testimonial reels

One talking clip becomes a reel where words and graphics sit **behind** the speaker and captions sit in front.

## Steps

1. Put the clip in `Raw/<client>/<reel>/`. Fill in `Brands/<client>/brand.yaml`.
2. `testimonial.py transcribe <client> <reel> --language gu` writes `transcript.txt`: every word with its time in the clip. English uses the `small` speech model, other languages `medium`. Always set the language.
3. Write `story.json` in the same folder (copy `templates/story.example.json`, or see the working demo in `Raw/demo-clinic/testimonial-demo/`).
4. `testimonial.py build <client> <reel>` cleans the sound, cuts out the person and makes the layers. The cutout is saved, so later builds are faster.
5. Check stills: in `Remotion/`, run `node scripts/stills.mjs <client> <reel> <output folder> 1,4,8`.
6. `testimonial.py render <client> <reel>` writes `Export/<client>/<reel>.mp4`. Add `--draft` for a quick preview, `--no-music` for an extra version without music.

After changing only words, colours or graphics, run `build` again (fast), then `render`.

## story.json

```json
{
  "clip": "clip.mp4",
  "cover": 2.0,
  "hookScenes": 1,
  "tag": { "text": "Back pain patient", "from": 1, "to": 1 },
  "end": { "line1": "Living with", "line2": "back pain?", "rating": "", "note": "One patient's own experience. Results vary." },
  "scenes": [ ... ]
}
```

| Key | Meaning |
|---|---|
| `clip` | File name of the talking clip |
| `cover` | Second of the finished reel used for the cover image |
| `hookScenes` | How many scenes at the start are the hook (used by the music) |
| `tag` | Small label over the speaker, shown from scene number to scene number (first scene = 0). Optional |
| `end` | End card text. Logo, button text, phone, address and website come from `brand.yaml` |
| `music` | Leave out for generated music, `"none"`, or a file name in this folder that you have the rights to |
| `denoise` | `false` turns AI noise removal off |

### A scene

```json
{
  "bg": "primary",
  "zoom": [1.18, 1.24],
  "lift": true,
  "clips": [ { "in": 16.4, "out": 18.9, "words": [["I", 16.45], ["feel", 16.6], ["*better.*", 16.9]] } ],
  "graphics": [ { "type": "lines", "lines": [ { "text": "FEEL" }, { "text": "BETTER", "at": 2 } ] } ]
}
```

- `bg`: `wall` (the real room), or a colour scene with a white paper-cut edge: `primary`, `dark`, `cream`.
- `clips`: parts of the source clip, in seconds. Several parts in one scene make jump cuts. `words` are the captions with their time **in the source clip**, from `transcript.txt`. `*word*` is an accent word.
- `zoom`: start and end zoom. Optional.
- `lift`: marks the scene where the music opens up. Use it once, at the turning point.
- Scenes play in the order you write them. For a hook, put the strongest sentence first and then start from the beginning.

### Graphics behind the speaker

`at` is a **word number in that scene** (first word = 0), so graphics land exactly on the spoken word.

| Type | Fields | Shows |
|---|---|---|
| `lines` | `lines`: up to 3 of `{text, at, until, color, outline, big}` | Giant words above and behind the head |
| `numbers` | `items`, `at` (one word number each), `label`, `labelAt` | Numbers that pop in as they are said |
| `dots` | `n`, `label`, `labelAt` | One dot per day, session or year |
| `gauge` | `percent`, `at`, `label`, `labelAt`, `filled` | A ten-part arc that fills to the result |
| `route` | `from`, `to`, `at`, `toAt` | A dotted path between two places |
| `photos` | `items`: up to 3 of `{src, at}` | Photos that slide in behind the speaker |
| `portrait` | `src`, `title`, `name`, `sub`, `at` | A cut-out photo of another person, full screen |
| `rings`, `quote` | none | Pulse rings; a big quote mark |

`color` is `primary`, `dark` or `light`. Photos go in `img/` inside the reel folder: `"src": "img/doctor.jpg"`.

## What makes it look premium

- 8 to 14 scenes in 30 to 50 seconds. Change the background on a change of thought, not on every cut.
- One idea behind the speaker at a time, 1 to 2 short words per line.
- 1 or 2 accent words per caption.
- Keep the logo for the end card.
- Cut "um", repeats and long pauses, but never change the meaning of what was said.
