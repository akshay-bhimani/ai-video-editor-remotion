# AI Video Editor with Remotion and Claude Code: Make Instagram Reels, Shorts and Marketing Videos from a Prompt

**A free, open-source AI video editor for Windows. Describe the video in plain words, and Claude Code edits it on your own PC with Remotion, FFmpeg and Whisper.** Make testimonial, informative, funny, product showcase, trending, quiz and before-and-after reels with automatic captions in English, Hindi and Gujarati.

![Examples of reels made with the AI video editor: testimonial, tips, funny chat, product showcase, trending, quiz, before and after, myth vs fact](docs/ai-video-editor-reel-examples.jpg)

Made by **Akshay Bhimani**, Sr SEO and AI Search Strategist
[LinkedIn](https://in.linkedin.com/in/akshay-bhimani) · [GitHub](https://github.com/akshay-bhimani)

---

## Install with one prompt

Open [Claude Code](https://claude.com/claude-code) in an empty folder on a Windows PC and paste:

> Install this video editor on my PC: https://github.com/akshay-bhimani/ai-video-editor-remotion . Download it into this folder, read SETUP.md, run the setup with the demo test, and show me the demo video when it works.

Claude downloads the package, installs everything that is missing, renders a short demo and shows it to you. After that you only need prompts like:

> Make a testimonial reel for my-clinic from the clip in Raw/my-clinic/review-1. The speaker talks in Gujarati.

**Without the prompt:** on GitHub click **Code → Download ZIP**, unzip it, and double-click **`Setup.bat`**.

## What it makes

**Any kind of short vertical video**, not only testimonials:

| Kind of reel | What you get |
|---|---|
| **Testimonial** | Big words and graphics *behind* the speaker, cutouts, colour scenes, captions, clean voice |
| **Informative** | Tips, how-to, myth against fact, statistics, charts, checklists |
| **Funny** | Memes with a reaction clip, funny chats, zoom and sound on the punchline |
| **Product showcase** | Product cut out of its photo, reveal, features, price, badge |
| **Offer, launch, event** | Countdown words, discount number, what you get, call to action |
| **Trending** | Fast cuts of words, photos and clips exactly on the beat |
| **Quiz** | Question, countdown, answer |
| **Before and after** | Sliding reveal between two photos or clips |
| **Story, motivation, quote** | Slow, cinematic text scenes |
| **Talking head** | Captions, zooms and graphics around someone who explains something |
| **Footage montage** | Your clips cut automatically to the music |

Something else? The 13 scene types can be mixed freely, and Claude can also write a custom animation with Remotion. Five looks (clean, bold, playful, premium, neon) use your own brand colours. Details: [REEL-TYPES.md](REEL-TYPES.md).

Every reel is 1080×1920, 30 fps, MP4, at −14 LUFS (the loudness Instagram and YouTube use), with a cover image. You can also get a version without music, for adding a trending sound in the Instagram app.

## Benefits

- **No editing skills needed.** No Premiere, After Effects or CapCut timeline. You talk, Claude edits.
- **No fee per video.** Everything runs on your PC. You only pay for the Claude plan you already use.
- **Private.** Cutouts, noise removal, speech-to-text and rendering all run locally. Your footage is not uploaded to a video service. (When Claude checks the edit, it does look at still frames and the transcript.)
- **Every client stays on brand.** Set the logo, colours, phone and website once per client. Every reel uses them.
- **English, Hindi and Gujarati.** Speech-to-text and on-screen fonts for all three. Other languages that Whisper knows can also be tried.
- **Clean sound from a phone clip.** Background noise is removed, the voice is balanced, and the music gets quieter when someone speaks.
- **Easy to change.** The whole edit is one readable file. Ask for a different hook, word or colour, and render again.
- **Honest by design.** The rules in `CLAUDE.md` tell Claude to show only what the speaker really said, and never to invent results or reviews.

## System requirements

| | Minimum | Recommended |
|---|---|---|
| System | Windows 10 (64-bit) | Windows 11 |
| Memory | 8 GB | 16 GB |
| Processor | 4 cores | 6 cores or more |
| Free disk | 6 GB | 15 GB |
| Graphics card | Not needed | Not needed (NVIDIA can speed up `reel.py` with `--gpu`) |
| Internet | For setup, about 1.5 GB (3 GB with the Gujarati/Hindi speech model) | Same |
| For the prompts | [Claude Code](https://claude.com/claude-code) with a paid Claude plan or API account | Same |

Tested on one PC: Windows 11, 12-thread processor, GTX 1650. The other values are estimates. **Mac and Linux are not supported** by the setup script.

Setup installs these if they are missing: Python 3.12, FFmpeg, Node.js, the Python packages, Remotion with its render browser, and the two AI tools.

## How to use it

1. **Add the brand once.** Copy `Brands/demo-clinic` to `Brands/<client>`, replace `logo.png`, and fill in `brand.yaml` (colours, phone, website, address). Or tell Claude: *"Add my brand, here is my logo and website."*
2. **Add the clip.** Put it in `Raw/<client>/<reel-name>/`. Use only letters, numbers and `-` in both names.
3. **Ask.** Open this folder in Claude Code and describe the reel. Say which language is spoken.
4. **Review.** Claude shows still frames first. Ask for changes in plain words.
5. **Post.** The finished video and cover are in `Export/<client>/`.

### Prompts that work well

- *"Make a testimonial reel for my-clinic from Raw/my-clinic/review-1. Hook: 60% recovered. Don't show the patient's name."*
- *"Make a funny chat reel for my-clinic about people who say they floss every day."*
- *"Make an informative reel for my-clinic: 3 mistakes when brushing, in Gujarati."*
- *"Make a product showcase for my-shop. The photo is in Raw/my-shop/new-bottle, price ₹299."*
- *"Make a trending style reel from the photos in Raw/my-shop/diwali, fast cuts on the beat."*
- *"Change the hook to 'Back pain?' and render again. I also need a version without music."*

### By hand, without Claude

Any kind of reel (see [REEL-TYPES.md](REEL-TYPES.md)):

```powershell
.venv\Scripts\python.exe create.py new my-shop my-first-reel --type product
```

```powershell
.venv\Scripts\python.exe create.py build my-shop my-first-reel
```

```powershell
.venv\Scripts\python.exe create.py render my-shop my-first-reel
```

Testimonial reel:

```powershell
.venv\Scripts\python.exe testimonial.py transcribe my-clinic review-1 --language gu
```

```powershell
.venv\Scripts\python.exe testimonial.py build my-clinic review-1
```

```powershell
.venv\Scripts\python.exe testimonial.py render my-clinic review-1 --no-music
```

For a testimonial, between the first and second step you write `story.json`, the edit itself. [TESTIMONIAL.md](TESTIMONIAL.md) explains it. For automatic reels, double-click `Make Reels.bat`.

## Tools used

| Tool | Job here | Licence |
|---|---|---|
| [Claude Code](https://claude.com/claude-code) | Understands your prompt, plans and runs the edit | Commercial (Anthropic) |
| [Remotion](https://www.remotion.dev) | Motion graphics and final render | Free for individuals and companies up to 3 people; larger companies [need a licence](https://www.remotion.dev/docs/license) |
| [FFmpeg](https://ffmpeg.org) | Cutting, colour, loudness, export | LGPL / GPL |
| [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | Speech-to-text with word timing | MIT |
| [Robust Video Matting](https://github.com/PeterL1n/RobustVideoMatting) | Cuts the person out of the background | GPL-3.0 |
| [DeepFilterNet](https://github.com/Rikorose/DeepFilterNet) | Removes background noise | MIT / Apache-2.0 |
| [ONNX Runtime](https://onnxruntime.ai) | Runs the cutout model on the processor | MIT |
| Python, NumPy, SciPy, Pillow | Audio chain, original music and sound effects, image work | Open source |
| React, Three.js | Drawing the graphics | MIT |
| [Google Fonts](https://fonts.google.com) | Plus Jakarta Sans, Instrument Serif, Noto Sans Gujarati and Devanagari, and others | Mostly OFL |

These tools are downloaded from their official sources during setup. They are not copied into this package. See [THIRD-PARTY.md](THIRD-PARTY.md).

## What is in the folder

| Path | What it is |
|---|---|
| `Setup.bat`, `setup.ps1`, [SETUP.md](SETUP.md) | One-time installation and help |
| `CLAUDE.md` | The rules Claude follows here |
| `testimonial.py`, [TESTIMONIAL.md](TESTIMONIAL.md) | Testimonial reel builder and its guide |
| `create.py`, `sound.py`, [REEL-TYPES.md](REEL-TYPES.md) | Builder for every other kind of reel, and its music and sounds |
| `reel.py`, `Make Reels.bat`, [FOOTAGE-REELS.md](FOOTAGE-REELS.md) | Automatic footage editor and its guide |
| `Remotion/` | Motion-graphics kit, templates, render scripts |
| `Brands/`, `Raw/`, `Export/` | Client settings, your footage, finished videos |
| `Reference/`, `Music/` | Optional: videos to copy the pace from, your own licensed music |
| `templates/` | Example files to copy |

## Honest limits

- **Rendering takes time.** A testimonial of about 45 seconds needs several minutes on a laptop; the person cutout is the slowest part.
- **Testimonial reels need one person facing the camera**, with some space above the head. Upright video works best.
- **Jokes and trends need you.** The tool does not know what is trending today, and it cannot copy a trending song. Give Claude the idea or a reference, and add the trending sound in the Instagram app.
- **It does not film or generate people.** Real clips and photos come from you. Drawn scenes, text, charts and product cutouts need no filming.
- **Check the captions.** Speech-to-text makes mistakes, more often in Gujarati and Hindi than in English. A person who speaks the language should read the captions before posting.
- **Get permission** before posting anyone's testimonial. Health and similar claims must follow your local advertising rules.
- **Music:** the built-in music is generated by the code. If you use other tracks, make sure you have the rights.

## Keep client files private

`.gitignore` keeps new files in `Raw/`, `Brands/` and `Export/` out of git, so `git add .` will not publish them by accident. **Uploading through the GitHub website ignores this protection.** Never drag client folders into a public repository.

## Credits

Created and maintained by **Akshay Bhimani**, Sr SEO and AI Search Strategist.

- LinkedIn: [in.linkedin.com/in/akshay-bhimani](https://in.linkedin.com/in/akshay-bhimani)
- GitHub: [github.com/akshay-bhimani](https://github.com/akshay-bhimani)

Built with Claude Code and the open-source tools listed above. This project is not affiliated with or endorsed by Anthropic, Remotion or the other tool makers.

## Licence

The code in this package is under the [MIT licence](LICENSE): free to use, change and share, as long as the copyright line stays. The tools it downloads keep their own licences.
