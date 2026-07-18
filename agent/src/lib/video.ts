// Slideshow video (Reels-friendly 1080x1350, ~3s per slide) built from
// the carousel slides with ffmpeg. ffmpeg is preinstalled on GitHub
// Actions ubuntu runners; install it locally if you run this on your PC.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const exec = promisify(execFile);

export async function slidesToVideo(slides: Buffer[]): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "cosmetech-video-"));
  try {
    for (const [i, s] of slides.entries()) {
      await writeFile(join(dir, `slide-${String(i).padStart(3, "0")}.png`), s);
    }
    const out = join(dir, "out.mp4");
    await exec("ffmpeg", [
      "-y",
      "-framerate",
      "1/3", // 3 seconds per slide
      "-pattern_type",
      "glob",
      "-i",
      join(dir, "slide-*.png"),
      "-vf",
      "scale=1080:1350,format=yuv420p",
      "-r",
      "30",
      "-c:v",
      "libx264",
      "-movflags",
      "+faststart",
      out,
    ]);
    return await readFile(out);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function ffmpegAvailable(): Promise<boolean> {
  try {
    await exec("ffmpeg", ["-version"]);
    return true;
  } catch {
    return false;
  }
}
