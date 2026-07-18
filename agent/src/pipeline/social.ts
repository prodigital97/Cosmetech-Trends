// The social loop (run every 4-6 hours):
//   recent published articles → pick the least-promoted one → generate
//   caption + visuals (carousel / single image / slideshow video) →
//   post to Instagram + Facebook (or dry-run to files) → log to sheet.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cfg } from "../config";
import { log } from "./../lib/log";
import { recentPosts, uploadImage, sanity, type RecentPost } from "../lib/sanity";
import { socialCopy } from "../lib/claude";
import { generateWithRetry } from "../lib/images";
import { buildCarousel, buildSingleImage } from "../lib/visuals";
import { slidesToVideo, ffmpegAvailable } from "../lib/video";
import {
  ensureTab,
  appendRows,
  readRows,
  SOCIAL_HEADERS,
} from "../lib/sheets";
import {
  metaConfigured,
  assertMetaConfig,
  postCarouselToInstagram,
  postImageToInstagram,
  postReelToInstagram,
  postImageToFacebook,
  type PostResult,
} from "../lib/social";

const OUT_DIR = join(process.cwd(), "out");

async function uploadVideoAsset(buf: Buffer, filename: string): Promise<string> {
  const asset = await sanity.assets.upload("file", buf, {
    filename,
    contentType: "video/mp4",
  });
  return asset.url;
}

export async function runSocialPipeline() {
  log("social", `Starting social pipeline (mode=${cfg.social.mode}, dryRun=${cfg.dryRun})`);
  const live = cfg.social.mode === "meta" && !cfg.dryRun;
  if (live) assertMetaConfig();

  // ── 1. Pick the article to promote ───────────────────────────────
  const posts = await recentPosts(cfg.social.maxArticleAgeDays);
  if (!posts.length) {
    log("social", "No recent articles to promote. Done.");
    return;
  }

  let promoted = new Map<string, number>(); // slug → times posted
  let runCount = 0;
  if (!cfg.dryRun) {
    await ensureTab(cfg.sheets.socialTab, SOCIAL_HEADERS);
    const rows = (await readRows(cfg.sheets.socialTab)).slice(1);
    runCount = rows.length;
    for (const r of rows) {
      if (r[1]) promoted.set(r[1], (promoted.get(r[1]) || 0) + 1);
    }
  }
  // Least-promoted first; ties → newest article first (list is already
  // newest-first from Sanity).
  const article: RecentPost = [...posts].sort(
    (a, b) => (promoted.get(a.slug) || 0) - (promoted.get(b.slug) || 0)
  )[0];
  const articleUrl = `${cfg.site.base}${cfg.site.postPath}${article.slug}`;
  log("social", `Promoting: "${article.title}"`);

  // ── 2. Copy + visuals ────────────────────────────────────────────
  const copy = await socialCopy(article.title, article.excerpt || "", articleUrl);
  const caption = `${copy.caption}\n\n${copy.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}`;

  // Rotate format by how many runs have happened.
  let format = cfg.social.formats[runCount % cfg.social.formats.length] || "image";
  if (format === "video" && (!cfg.social.videoEnabled || !(await ffmpegAvailable()))) {
    log("social", "Video unavailable (disabled or no ffmpeg); falling back to carousel");
    format = "carousel";
  }

  // Background: reuse the article's thumbnail; generate fresh art if none.
  let background: Buffer;
  if (article.imageUrl) {
    const res = await fetch(article.imageUrl);
    if (!res.ok) throw new Error(`Could not fetch article image (${res.status})`);
    background = Buffer.from(await res.arrayBuffer());
  } else {
    background = await generateWithRetry(
      `Premium cosmetics editorial background, abstract beauty product photography, soft light, purple tones, no text. Theme: ${article.title}`
    );
  }

  const category = "Trends";
  let mediaBuffers: Buffer[] = [];
  let videoBuffer: Buffer | null = null;

  if (format === "image") {
    mediaBuffers = [await buildSingleImage({ hook: copy.hook, category, background })];
  } else {
    mediaBuffers = await buildCarousel({
      hook: copy.hook,
      slides: copy.slides,
      category,
      background,
    });
    if (format === "video") {
      videoBuffer = await slidesToVideo(mediaBuffers);
    }
  }

  // ── 3. Publish (or dry-run) ──────────────────────────────────────
  const stamp = new Date().toISOString();
  const results: PostResult[] = [];
  let mediaUrls: string[] = [];
  let status = "dry-run";

  if (live && metaConfigured()) {
    // Meta needs public URLs → host media on the Sanity CDN.
    if (videoBuffer) {
      const url = await uploadVideoAsset(videoBuffer, `social-${article.slug}-${Date.now()}.mp4`);
      mediaUrls = [url];
      if (cfg.social.igUserId) results.push(await postReelToInstagram(url, caption));
    } else {
      for (const [i, buf] of mediaBuffers.entries()) {
        const { url } = await uploadImage(buf, `social-${article.slug}-${Date.now()}-${i}.png`);
        mediaUrls.push(url);
      }
      if (cfg.social.igUserId) {
        results.push(
          mediaUrls.length > 1
            ? await postCarouselToInstagram(mediaUrls, caption)
            : await postImageToInstagram(mediaUrls[0], caption)
        );
      }
    }
    if (cfg.social.fbPageId && mediaUrls.length) {
      results.push(await postImageToFacebook(mediaUrls[0], caption, articleUrl));
    }
    status = "posted";
    log("social", `Posted to: ${results.map((r) => r.platform).join(", ")}`);
  } else {
    await mkdir(OUT_DIR, { recursive: true });
    for (const [i, buf] of mediaBuffers.entries()) {
      const p = join(OUT_DIR, `social-${article.slug}-${i}.png`);
      await writeFile(p, buf);
      mediaUrls.push(p);
    }
    if (videoBuffer) {
      const p = join(OUT_DIR, `social-${article.slug}.mp4`);
      await writeFile(p, videoBuffer);
      mediaUrls.push(p);
    }
    await writeFile(
      join(OUT_DIR, `social-${article.slug}-caption.txt`),
      caption
    );
    log("social", `[dry-run] Assets saved to ${OUT_DIR}`);
  }

  // ── 4. Log the run ───────────────────────────────────────────────
  if (!cfg.dryRun) {
    await appendRows(cfg.sheets.socialTab, [
      [
        stamp,
        article.slug,
        articleUrl,
        format,
        results.map((r) => r.platform).join("+") || "none",
        copy.caption.slice(0, 500),
        mediaUrls.join(" | "),
        status,
      ],
    ]);
  }
  log("social", "Done.");
}
