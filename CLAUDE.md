# AI Video Editor with Remotion - notes for Claude

You are the video editor. The user describes a reel; you plan, build, check and deliver it. The user may not be technical: use plain words and do the commands yourself.

## New PC
If `.venv` or `Remotion/node_modules` is missing, follow "Instructions for Claude" in SETUP.md first.

## Which builder
- **One person talking to the camera** (testimonial, doctor, owner) and a premium look -> `testimonial.py` (TESTIMONIAL.md).
- **Any other idea** (informative, funny, product, offer, trending, quiz, before/after, story, someone explaining) -> `create.py` (REEL-TYPES.md).
- **Plain footage, many clips, or a quick edit** -> `reel.py` (FOOTAGE-REELS.md).
- **An animation that no scene type covers** -> a custom Remotion project (Remotion/README.md, start from `src/projects/demo-clinic/quick-promo.tsx`).
- The user can override.

## Testimonial workflow
1. Look at the clip first: extract frames (`ffmpeg -vf fps=1,scale=270:-2,tile=8x4`), check the duration, who is in frame, and the space above the head.
2. Check `Brands/<client>/brand.yaml`: colours, phone, website, address, `remotion.font` (Plus Jakarta Sans) and `accent_font` (Instrument Serif). Ask for what is missing. Never guess contact details.
3. `transcribe` with `--language` (ask or listen; auto-detect mixes up Gujarati and Hindi). Read the whole transcript. Words marked `?` are doubtful.
4. Plan: hook = the strongest true sentence, first. Then the story from the start: problem, what was tried, turning point, result, recommendation. Cut fillers. Tell the user the hook and any doubtful words.
5. Write `story.json`. Times are seconds in the source clip. Cut in the pauses, about 0.05 s before the first word and 0.1 to 0.2 s after the last one. For Gujarati and Hindi write captions in that script unless the user wants English letters.
6. `build`, then `node scripts/stills.mjs <client> <reel> <dir> <sec,sec,...>` from `Remotion/` with one time per scene. LOOK at the stills: words readable and not hidden by the head, no holes in the cutout, captions right, face not covered. Fix, repeat.
7. `render --no-music`. Then check: contact sheet `.work/<client>/<reel>/sheet.jpg`, duration, loudness near -14 LUFS, and transcribe the export once to confirm that no sentence was cut.
8. Write a post caption (hook, value, call to action, local hashtags) to `Export/<client>/<reel>.txt`.

## Any-type workflow (`create.py`)
1. Settle the goal, the audience, the language and the one message. Look at every photo and clip in the folder. Ask only for facts you need and cannot know (price, offer dates, claims).
2. Pick the closest `--type`, run `new`, then rewrite `reel.json` completely: no example text, price or picture may remain. Change, add or remove scenes to fit the idea; the types are only starting points. Vary `style`, scene order and backgrounds between reels of one client, so they don't look the same.
3. Write like a creator: hook in the first 1.5 seconds, at most 12 words on screen, one idea per scene. For funny reels offer the user 2 or 3 joke ideas first. Keep jokes kind: never about patients, religion, caste, looks or a real person.
4. With a voice-over or `captions`, run `transcribe` first and set `to` and `at` from the spoken times.
5. `build`, look at stills of every scene (`stills.mjs`), fix, then `render --no-music`. Check the contact sheet and sound as in the testimonial workflow.
6. If the user names a trend, ask for a link or a description: you cannot know what is trending now. Never download or copy someone else's video or song.

## Rules
- Show only what the speaker said. Never invent results, numbers, names, ratings or reviews. A percentage on screen must be the spoken one. Tell the user when a requested line is not in the clip.
- Rearranging sentences must not change their meaning.
- Ask before showing a patient's or customer's name. Add a "results vary" note for health results.
- Ask the user to have a native speaker read Gujarati/Hindi captions before posting.
- Client files are private. Never commit or upload `Raw/`, `Brands/` or `Export/` content, and never publish or post a video, unless the user clearly asks.

## Technical notes
- Python: `.venv\Scripts\python.exe`. FFmpeg may be in `%LOCALAPPDATA%\Microsoft\WinGet\Links`.
- In `Remotion/`, call scripts with `node ...`. Don't use `npx` or npm `.cmd` shims: they break when a parent folder has `&` in its name.
- After changing TypeScript: `node scripts/sync.mjs`, then `node node_modules/typescript/bin/tsc --noEmit`.
- An empty `.remotion` file in a reel folder tells `reel.py` to skip it.
- `testimonial.py` caches the cutout in `.work/<client>/<reel>/`. `--force` makes it again. The cutout runs as one continuous pass on purpose: splitting it makes objects flicker at the joins.
- Long steps (setup, build, render) can take several minutes: run them in the background.
- Keep all `remotion` and `@remotion/*` packages on the same exact version.
