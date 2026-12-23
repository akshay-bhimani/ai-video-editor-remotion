# Remotion reels (motion graphics)

The second reel maker in this folder. `reel.py` edits **real footage** automatically. Remotion builds **designed, animated reels** from code: kinetic captions, logo reveals, stamps, counters, name cards, 3D, branded end cards.

It shares everything with `reel.py`:

| What | Where |
|---|---|
| Brand colours, logo, phone, address | `Brands/<client>/brand.yaml` + `logo.png` (extra `remotion:` block, see below) |
| Footage, photos, voice-over, music | `Raw/<client>/<reel>/` (one reel) and `Raw/<client>/_shared/` (reused by many reels) |
| Finished reels | `Export/<client>/<reel>.mp4`, `<reel>.jpg` cover, `<reel>_no-music.mp4` |
| The reel itself | `Remotion/src/projects/<client>/<reel>.tsx` |

## Use it

- **Preview and tweak**: double-click `Remotion Studio.bat` (opens in the browser; every reel is listed by client).
- **Render**: `Make Remotion Reel.bat <client> <reel>`, e.g. `Make Remotion Reel.bat demo-clinic quick-promo`
  - add `--no-music` to also make the version for trending Instagram audio
  - add `--draft` for a quick half-size preview
- Or ask Claude: *"Make a Remotion reel for my-clinic from the clips in Raw/my-clinic/new-offer"*.

A render: copies the brand + media into `public/`, makes word timings for any `vo*.mp3/wav` (faster-whisper, so captions follow the real speech), renders H.264, sets loudness to -14 LUFS, saves a cover and a contact sheet (`.work/<client>/<reel>/sheet.jpg`).

## Making a new reel

1. Put the media in `Raw/<client>/<reel>/`. Add an empty file named `.remotion` there so `Make Reels.bat` (reel.py) leaves it alone.
2. Create `src/projects/<client>/<reel>.tsx`:
   - **Quick**: copy `src/projects/demo-clinic/quick-promo.tsx` and fill in the spec (hook, shots, beats, music, end card). No timeline code.
   - **Custom**: write a component with kit pieces on a timeline with `<At from to>`; `src/templates/promo.tsx` shows how.
3. Preview in Studio, then render.

Media paths inside a reel: `"01.mp4"` = this reel's folder, `"_shared/clips/a.mp4"` = the client's shared folder, `"sfx/whoosh.mp3"` = shared sound effects in `Remotion/public/sfx`.

   - **Testimonial**: don't write code, use `testimonial.py` (see ../TESTIMONIAL.md).

## The kit (`src/kit`)

| Piece | What it does |
|---|---|
| `Shots` / `ShotLayer` | full-screen clips and photos: punch-in zoom-blur cut, slow push, white flash, grade |
| `Shade`, `Finish`, `ProgressBar`, `SafeZoneGuide` | readability gradient, vignette + grain, top progress bar, Reels safe-zone guides |
| `Captions` | word-by-word karaoke captions from `vo.words.json`; `highlight`, `hide` ranges, `fix` spellings |
| `HookTitle` | first-seconds scroll-stopper; `*word*` gets the brand colour |
| `LocationChip`, `RatingChip`, `LogoReveal`, `LogoBug` | location pill, Google-rating pill, logo card with light sweep, corner logo |
| `Stamp`, `BulletStack`, `Hud`, `NameCard` | slam-in stamps, sliding service pills, tech corner brackets, doctor lower-third |
| `BigWord`, `StatCounter` | "Your / SMILE." accent words, counting numbers |
| `EndCard` | logo, subline, headline, pulsing phone button, address, areas served |
| `VoiceOver`, `Music`, `Sfx` | voice-over, music bed with fades (off in the no-music variant), whooshes on cuts |

Everything takes its colours and fonts from the brand, so the same reel code works for any client.

## brand.yaml additions for Remotion

```yaml
remotion:
  font: "Poppins"                 # Google font: Plus Jakarta Sans, Poppins, Montserrat, Inter, Outfit, Anton, Bebas Neue,
                                  #   Noto Sans Devanagari, Noto Sans Gujarati (see src/kit/fonts.ts)
  accent_font: "Instrument Serif" # italic accent: Instrument Serif, Playfair Display, DM Serif Display
  dark: "#43266B"                 # deep colour for pills, shades, text
  location: "Area · City"
  areas: ["Area 1", "Area 2"]
  subline: "Dr. Name · Credentials"
```

Optional logo files next to `logo.png`: `logo_white.png` (for dark backgrounds), `logo_mark.png` (icon only).

## Notes

- All `remotion` / `@remotion/*` packages must stay on the **same exact version** (now 4.0.550). Upgrade them together.
- Scripts call Node directly (not npm's `.cmd` shims) because those break in folders with `&` in the name.
- License: free for individuals and companies of up to 3 people; larger companies need a Remotion company license.
