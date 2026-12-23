import { Config } from "@remotion/cli/config";

// Instagram / YouTube Shorts friendly master: H.264 High, high quality, yuv420p.
Config.setCodec("h264");
Config.setCrf(16);
Config.setPixelFormat("yuv420p");
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);
Config.setColorSpace("bt709"); // brand colours look the same in every player
Config.setAudioBitrate("192k");
Config.setOverwriteOutput(true);
// Half the cores: leaves the PC usable and avoids rare video-decoder crashes under heavy parallel load.
Config.setConcurrency(Math.max(2, Math.floor(require("os").cpus().length / 2)));
