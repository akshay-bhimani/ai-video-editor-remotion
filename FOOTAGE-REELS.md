# Automatic footage reels (`reel.py`)

Clips in, captioned and branded 9:16 reel out, without writing anything. For words behind the speaker, use [TESTIMONIAL.md](TESTIMONIAL.md) instead; for designed reels of any kind, [REEL-TYPES.md](REEL-TYPES.md).

## Folders

| Folder | What goes in it |
|---|---|
| `Brands/<client>/` | `logo.png` (transparent PNG is best). On the first run a `brand.yaml` is created with colours read from the logo. Fill in phone, website, address, CTA and hashtags once. Optional: `fonts/` (.ttf) and `music/` (royalty-free tracks). |
| `Raw/<client>/` | Clips for **one** reel, or `Raw/<client>/<reel-name>/` for several reels. Name clips `01_…`, `02_…` to set the order. Photos work too (slow zoom). Optional `job.yaml` (copy from `templates/job.yaml`). |
| `Reference/<client>/` | Optional reference reels. The maker copies their **length and cut speed**. Use `Reference/<client>/<reel-name>/` for one reel only. |
| `Music/` | Shared royalty-free music, used when a brand has none of its own. |
| `Export/<client>/` | Output: `.mp4` reel, `.jpg` thumbnail, `.txt` post caption with CTA, phone and hashtags. |

Use the same `<client>` name (e.g. `smile-dental`) in Brands, Raw and Reference.

## Run

- **Double-click `Make Reels.bat`.** It makes every new or changed reel. Reels that haven't changed are skipped.
- One client: `"Make Reels.bat" smile-dental`
- Remake anyway: `"Make Reels.bat" smile-dental --force`
- Faster encode on the NVIDIA GPU: add `--gpu`

## What it does automatically

**Talking clips** (doctor, owner, testimonial) are detected by speech:
- cuts pauses and "um/uh"
- jump cuts with a punch-in zoom on every other cut
- word-by-word captions in bold, with the current word in the brand colour
- b-roll clips from the same folder cut over the speech

**B-roll / promo clips** (no speech):
- picks the sharpest, best-lit moments of each clip
- cuts on the music beat
- adds the `points:` from job.yaml as on-screen text

**Every reel gets:**
- a hook title for the first 3 seconds
- the logo on screen
- a colour grade
- loudness set to −14 LUFS (the Instagram/YouTube level)
- a branded end card with the CTA button, phone and website
- text kept inside the Reels safe zone, so the like/comment buttons don't cover it

Output: 1080×1920, 30 fps, H.264 High, AAC 192k.

## Tips for more reach

- The **hook** matters most: say it in the first 2 seconds and write it in `hook:`.
- For **trending audio**, set `music: none` (or a low `music_volume`), export, then add the trending sound in the Instagram app before posting. Only in-app audio counts toward the trend.
- Hindi/Gujarati speech: set `language: hi` or `gu` in brand.yaml and add `--model medium` to the command (much more accurate). Use a font that has those letters (e.g. `Nirmala UI`, or put Noto Sans Devanagari/Gujarati .ttf files in `Brands/<client>/fonts/`).
- Ask Claude: *"make a reel for smile-dental from the new clips"*. Claude will look at the clips, write the hook, points and CTA, run the maker and check the result.

## Example

`Raw/demo-clinic/promo` and `Raw/demo-clinic/talking` are test clips made of colour patterns. The first double-click on `Make Reels.bat` makes them into two sample reels in `Export/demo-clinic/`. Delete these two folders when you no longer need them. To make only one:

```powershell
.venv\Scripts\python.exe reel.py demo-clinic promo
```
