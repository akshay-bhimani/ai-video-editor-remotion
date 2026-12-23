# Any kind of reel

`create.py` builds a reel from one file, `reel.json`. No code. Mix the scene types freely to make a kind of reel that is not in the list.

## Ready starting points

| `--type` | Good for |
|---|---|
| `informative` | Tips, how-to, "3 mistakes", education |
| `myths` | Myth against fact, wrong against right |
| `funny-meme` | Joke on top, reaction clip below, zoom on the punchline |
| `funny-chat` | A funny conversation in chat bubbles |
| `product` | Product showcase: reveal, features, price |
| `offer` | Sale, launch, event, announcement |
| `trending` | Fast cuts on the beat with words, photos and clips |
| `quiz` | Question, countdown, answer |
| `before-after` | Before and after with a sliding reveal |
| `story` | Emotional or motivational story, quotes |
| `talking` | Someone explains on camera, with captions and graphics |

For a customer talking, with words *behind* the speaker, use [TESTIMONIAL.md](TESTIMONIAL.md).

## Steps

```powershell
.venv\Scripts\python.exe create.py new my-shop diwali-offer --type offer
```

```powershell
.venv\Scripts\python.exe create.py build my-shop diwali-offer
```

```powershell
.venv\Scripts\python.exe create.py render my-shop diwali-offer --no-music
```

`new` puts an example `reel.json` (and demo pictures) in `Raw/my-shop/diwali-offer/`. **Replace every example word, price and picture with real ones** before you build. Your own photos and clips go in the same folder. `--draft` renders a quick preview.

## reel.json

```json
{
  "style": "playful",
  "music": "funny",
  "end": { "line1": "Follow for", "line2": "more" },
  "scenes": [
    { "type": "text", "text": "Every client *ever*", "emoji": "😅" },
    { "type": "list", "title": "They *say*", "items": ["Small change", "Quick call", "Last edit"] }
  ]
}
```

| Key | Meaning |
|---|---|
| `style` | `clean`, `bold`, `playful`, `premium` or `neon`. Colours always come from `brand.yaml` |
| `music` | Generated mood: `upbeat`, `funny`, `calm`, `tech`, `cinematic`, `hype`. Or `"none"`, or your own music file (add `bpm` to cut on its beat) |
| `voice` | A recorded voice-over file. Captions are made from it. `voiceAt`: second it starts |
| `language` | Spoken language: `en`, `hi`, `gu` ... |
| `fix` | Corrects misheard caption words: `{ "wrong": "right" }` |
| `highlight` | Caption words in the accent colour |
| `beatSync` | Scene changes land on the music beat. On by default without a voice-over |
| `cover` | Second used for the cover picture |
| `progress` | `true` shows a progress bar |
| `handle` | Small `@name` at the top |
| `end` | End card: `line1`, `line2`, `button`, `rating`, `note`. `false` = no end card (good for memes that loop) |

## Scenes

| `type` | Needs | Optional |
|---|---|---|
| `text` | `text` | `sub` |
| `clip` | `src` (video or photo, full screen) | `from`, `speed`, `volume`, `captions`, `text`, `pos` (`top` `center` `bottom`), `fit` (`crop` or `blur` for landscape), `zoomAt`, `shake` |
| `meme` | `text`, `src` | `from`, `speed`, `volume`, `zoomAt`, `shake` |
| `chat` | `messages`: `{ "text", "me": true }` | `name` |
| `list` | `items` (up to 6): text, or `{ "text", "icon", "emoji" }` | `title`, `icon` (`number` `check` `cross` `none`), `at` |
| `tip` | `title` | `number`, `text`, `src` |
| `compare` | `left`, `right`: `{ "title", "items" }`, or `{ "title", "src" }` for a before/after slider | |
| `stat` | `value` (a number that counts up) | `prefix`, `suffix`, `label` |
| `chart` | `bars` (up to 6): `{ "label", "value" }` | `title`, `unit` |
| `quiz` | `question`, `options` (up to 4), `answer` (first option = 0) | `reveal` (second) |
| `product` | `src` | `name`, `price`, `oldPrice`, `badge`, `features`, `cut`, `at` |
| `quote` | `text` | `by` |
| `beats` | `items`: words, or `{ "src", "text", "from" }`, one per beat | `every` (beats per item) |

**In every scene:** `dur` (seconds, otherwise set from the reading time) or `to` (end time in the reel, useful with a voice-over), `bg` (`primary` `accent` `dark` `light` `white` `black` or `#RRGGBB`), `back` (photo or video behind the content), `emoji`, `sticker`, `in` (`circle` `slide` `zoom` `fade` `cut`), `sfx`.

- `*word*` is an accent word. `\n` starts a new line.
- `cut` on a product: `"plain"` removes a white or one-colour background, `"person"` cuts out a person. A transparent PNG needs no `cut`.
- `at`: seconds from the start of the scene, one for each item, to match a voice.
- `sfx`: a sound or a list of `{ "name", "at" }`: `whoosh` `pop` `ding` `boom` `buzz` `boing` `riser` `tick` `sad` `tada` `click`. `"none"` turns off the automatic sounds of that scene.
- `captions: true` on a `clip` writes down what the person says. Read the words first with `create.py transcribe <client> <reel> --file clip.mp4`.

## What makes each type work

- **Informative:** promise one thing in the hook. One idea per scene, at most 12 words on screen. End with "save this".
- **Funny:** one joke per reel, 5 to 12 seconds. Leave a short pause before the punchline, then `zoomAt` or `sfx` on it. No sales talk; `"end": false` often works best.
- **Product:** show the product in the first 2 seconds. Benefits, not specifications. Only real prices and offers.
- **Trending:** first frame must already be moving. To use a trending sound, render with `--no-music` and add the sound in the Instagram app: only then does the reel count for that sound.
- **Quiz:** make the answer slightly surprising and ask for comments.
- **Story:** short lines, slow pace, `premium` style.
