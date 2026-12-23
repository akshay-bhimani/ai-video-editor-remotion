# Third-party tools

The MIT licence of this package covers only its own code. Setup downloads the tools below from their official sources. Each keeps its own licence.

| Tool | Source | Licence | Note |
|---|---|---|---|
| Remotion 4.0.550 | npm (`remotion`, `@remotion/*`) | Remotion licence | Free for individuals and companies of up to 3 people. Larger companies need a company licence: https://www.remotion.dev/docs/license |
| Robust Video Matting v1.0.0 | https://github.com/PeterL1n/RobustVideoMatting | GPL-3.0 | Model file downloaded to `tools/`, not shared with this package |
| DeepFilterNet 0.5.6 | https://github.com/Rikorose/DeepFilterNet | MIT or Apache-2.0 | Program downloaded to `tools/` |
| faster-whisper 1.2.1 and Whisper models | PyPI, Hugging Face (Systran) | MIT | Model downloaded on first use |
| FFmpeg (full build) | winget `Gyan.FFmpeg` | GPL-3.0 | Installed as a separate program |
| Python packages | PyPI, see `requirements.txt` | Open source, each its own | |
| React, Three.js and other npm packages | npm, see `Remotion/package-lock.json` | Mostly MIT | |
| Fonts | Google Fonts, loaded when rendering | Mostly SIL Open Font License | |

`tools/` files are checked against fixed SHA-256 fingerprints in `setup.ps1`.
