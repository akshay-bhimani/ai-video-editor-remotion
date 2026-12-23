# Setup (Windows 10 / 11)

## Quick way

Double-click **`Setup.bat`**. It can be run again at any time; finished steps are skipped.

Or in PowerShell, inside this folder, with the demo test:

```powershell
powershell -ExecutionPolicy Bypass -File setup.ps1 -Test
```

| Option | What it adds |
|---|---|
| `-Test` | Renders a short demo to `Export/demo-clinic/testimonial-demo_draft.mp4` |
| `-Indic` | Downloads the larger speech model for Gujarati and Hindi now (about 1.5 GB) instead of on first use |
| `-NoRemotion` | Installs only the automatic footage editor |

## Instructions for Claude

When someone asks you to install this package:

1. If they gave a GitHub link, download it into their folder: `git clone <link>`, or without git, download and unzip `<link>/archive/refs/heads/main.zip`. If the repository holds a single zip or an extra folder level, find the folder with `setup.ps1`.
2. Tell them it downloads about 1.5 GB (3 GB with `-Indic`) and installs Python 3.12, FFmpeg and Node.js if missing. Ask whether they need Gujarati or Hindi.
3. Run `setup.ps1 -Test` (plus `-Indic` if needed) **in the background**: slow internet can make it take longer than a normal command limit. Windows may show an approval window for an installer; the user must click it.
4. If a step fails, use the table below, then run setup again.
5. Look at frames from `Export/demo-clinic/testimonial-demo_draft.mp4`. The words must be *behind* the drawn speaker. Show the user the video.
6. Explain the next step: add a brand in `Brands/<client>` and a clip in `Raw/<client>/<reel-name>/`.

## If something fails

| Problem | Fix |
|---|---|
| `winget` not found | Install "App Installer" from the Microsoft Store, then run setup again. |
| Python, FFmpeg or Node "not visible yet" | Close the window and run setup again. |
| A download stops | Run setup again. It continues where it stopped. |
| "does not match its known fingerprint" | The download was damaged. Run setup again. |
| Antivirus removes `tools/deep-filter.exe` | Reels still work: a simpler noise filter is used automatically. |
| `npm ci` fails | Check the internet connection and that the folder is not inside OneDrive, then run setup again. |
| "no person found in the clip" | The testimonial builder needs one person facing the camera. Use `reel.py` for other footage. |
| Rendering runs out of memory | Close other programs, or render with `--draft` first. |

## Remove it

Delete this folder. Speech models are stored separately in `%USERPROFILE%\.cache\huggingface`. Python, FFmpeg and Node.js can be removed in Windows Settings → Apps.
