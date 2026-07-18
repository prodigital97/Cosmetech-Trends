// Market news research via Google News RSS — free, no API key.
// We only use public headlines + links as research signals; article
// bodies are never scraped. The blog itself is written fresh by Claude.

import { XMLParser } from "fast-xml-parser";
import { cfg } from "../config";
import { log } from "./log";

export interface NewsItem {
  headline: string;
  link: string;
  source: string;
  publishedAt: string;
}

export async function searchNews(topic: string, limit: number): Promise<NewsItem[]> {
  const [hl, gl] = cfg.pipeline.newsLocale.split("-");
  const q = encodeURIComponent(`${topic} cosmetics beauty industry`);
  const url = `https://news.google.com/rss/search?q=${q}&hl=${hl || "en"}&gl=${
    gl || "IN"
  }&ceid=${gl || "IN"}:${hl || "en"}`;

  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (CosmetechAgent/1.0)" },
  });
  if (!res.ok) {
    log("news", `RSS fetch failed for "${topic}" (${res.status}); skipping`);
    return [];
  }
  const xml = await res.text();
  const parsed = new XMLParser({ ignoreAttributes: false }).parse(xml);
  const items = parsed?.rss?.channel?.item;
  const list = Array.isArray(items) ? items : items ? [items] : [];

  return list.slice(0, limit).map((it: any) => ({
    headline: String(it.title || "").trim(),
    link: String(it.link || "").trim(),
    source: String(it.source?.["#text"] || it.source || "").trim(),
    publishedAt: String(it.pubDate || "").trim(),
  }));
}
