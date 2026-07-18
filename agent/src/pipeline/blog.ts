// The daily blog loop:
//   site categories → market news → Google Sheet → rewrite for Cosmetech
//   → write article → AI thumbnail → publish to Sanity (= live on the site)
//
// Every topic's journey is tracked as a row in the Topics tab, so the
// sheet is both audit log and dedup memory.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cfg } from "../config";
import { log } from "../lib/log";
import { searchNews } from "../lib/news";
import {
  ensureTab,
  appendRows,
  readRows,
  updateRow,
  TOPIC_HEADERS,
} from "../lib/sheets";
import {
  getCategories,
  existingTitles,
  slugExists,
  slugify,
  uploadImage,
  publishPost,
  type SiteCategory,
} from "../lib/sanity";
import { rewriteTopic, writeArticle } from "../lib/claude";
import { generateWithRetry, thumbnailPrompt } from "../lib/images";

const OUT_DIR = join(process.cwd(), "out");

interface Candidate {
  category: SiteCategory;
  headline: string;
  link: string;
}

export async function runBlogPipeline() {
  log("blog", `Starting blog pipeline (dryRun=${cfg.dryRun})`);

  // ── 1. Categories from the live site ─────────────────────────────
  let categories = await getCategories();
  if (!categories.length) {
    log("blog", "No categories found on the site; using defaults");
    categories = [
      { title: "Skincare" },
      { title: "Haircare" },
      { title: "Makeup" },
      { title: "Beauty Tech" },
      { title: "Industry News" },
    ];
  }
  log("blog", `Categories: ${categories.map((c) => c.title).join(", ")}`);

  // ── 2. Market news per category ──────────────────────────────────
  const seenLinks = new Set<string>();
  const seenHeadlines = new Set<string>();
  if (!cfg.dryRun) {
    await ensureTab(cfg.sheets.topicsTab, TOPIC_HEADERS);
    for (const row of (await readRows(cfg.sheets.topicsTab)).slice(1)) {
      if (row[3]) seenLinks.add(row[3]);
      if (row[2]) seenHeadlines.add(row[2].toLowerCase());
    }
  }

  const candidates: Candidate[] = [];
  for (const category of categories) {
    const items = await searchNews(category.title, cfg.pipeline.newsPerCategory);
    for (const item of items) {
      if (!item.headline || seenLinks.has(item.link)) continue;
      if (seenHeadlines.has(item.headline.toLowerCase())) continue;
      candidates.push({ category, headline: item.headline, link: item.link });
    }
  }
  log("blog", `Found ${candidates.length} fresh headlines`);
  if (!candidates.length) {
    log("blog", "Nothing new today. Done.");
    return;
  }

  // ── 3. Log researched topics to the sheet ────────────────────────
  const today = new Date().toISOString().slice(0, 10);
  const startRow = cfg.dryRun
    ? 0
    : (await readRows(cfg.sheets.topicsTab)).length + 1;
  if (!cfg.dryRun) {
    await appendRows(
      cfg.sheets.topicsTab,
      candidates.map((c) => [
        today,
        c.category.title,
        c.headline,
        c.link,
        "",
        "",
        "researched",
        "",
        "",
      ])
    );
  }

  // ── 4-7. Rewrite → write → thumbnail → publish, up to the cap ────
  const titles = await existingTitles();
  let published = 0;

  for (const [i, cand] of candidates.entries()) {
    if (published >= cfg.pipeline.maxPostsPerRun) break;
    const rowIndex = startRow + i; // 1-indexed sheet row for this candidate
    const setStatus = async (patch: Partial<Record<number, string>>) => {
      if (cfg.dryRun) return;
      const rows = await readRows(cfg.sheets.topicsTab);
      const row = rows[rowIndex - 1] || [];
      for (const [col, val] of Object.entries(patch)) row[Number(col)] = val!;
      await updateRow(cfg.sheets.topicsTab, rowIndex, row as string[]);
    };

    try {
      // Rewrite for Cosmetech (editor may reject irrelevant headlines).
      const topic = await rewriteTopic(cand.category.title, cand.headline, titles);
      if (!topic) {
        await setStatus({ 6: "rejected" });
        continue;
      }
      const slug = slugify(topic.title);
      if (await slugExists(slug)) {
        await setStatus({ 6: "duplicate" });
        continue;
      }
      log("blog", `Writing: "${topic.title}" [${cand.category.title}]`);
      await setStatus({ 4: topic.title, 5: slug, 6: "writing" });

      // Full article.
      const draft = await writeArticle(topic.title, topic.angle, cand.category.title);

      // Thumbnail.
      let imageAssetId: string | null = null;
      try {
        const png = await generateWithRetry(thumbnailPrompt(draft.thumbnailPrompt));
        if (cfg.dryRun) {
          await mkdir(OUT_DIR, { recursive: true });
          await writeFile(join(OUT_DIR, `${slug}.png`), png);
        } else {
          imageAssetId = (await uploadImage(png, `${slug}.png`)).assetId;
        }
      } catch (err) {
        log("blog", `Thumbnail failed for "${topic.title}" — publishing without image`);
      }

      // Publish to Sanity → live on the website + Trends app.
      const articleUrl = `${cfg.site.base}${cfg.site.postPath}${slug}`;
      if (cfg.dryRun) {
        await mkdir(OUT_DIR, { recursive: true });
        await writeFile(
          join(OUT_DIR, `${slug}.json`),
          JSON.stringify({ topic, draft }, null, 2)
        );
        log("blog", `[dry-run] Would publish "${topic.title}" → ${articleUrl}`);
      } else {
        const { id } = await publishPost({
          title: topic.title,
          slug,
          excerpt: draft.excerpt,
          blocks: draft.blocks,
          imageAssetId,
          imageAlt: topic.title,
          category: cand.category,
        });
        await setStatus({ 6: "published", 7: id, 8: articleUrl });
      }

      titles.unshift(topic.title); // avoid same-run duplicates
      published++;
    } catch (err) {
      log("blog", `Failed on "${cand.headline}": ${err instanceof Error ? err.message : err}`);
      await setStatus({ 6: `failed:${err instanceof Error ? err.message.slice(0, 80) : "unknown"}` });
    }
  }

  log("blog", `Done. Published ${published} article(s).`);
}
