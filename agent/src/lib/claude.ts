// All LLM work: turning market headlines into Cosmetech-specific topics,
// writing the full article, thumbnail prompts, and social captions.

import Anthropic from "@anthropic-ai/sdk";
import { cfg } from "../config";
import type { ContentBlock } from "./sanity";

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic({ apiKey: cfg.anthropic.apiKey }));

async function ask(system: string, user: string, maxTokens = 4000): Promise<string> {
  const msg = await client().messages.create({
    model: cfg.anthropic.model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: user }],
  });
  return msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

// Parse a JSON object out of a model reply, tolerating code fences.
function parseJson<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error(`No JSON found in reply: ${text.slice(0, 200)}`);
  return JSON.parse(raw.slice(start, end + 1)) as T;
}

const BRAND_VOICE = `You write for ${cfg.site.brand} (cosmetech.co.in), an Indian
cosmetics & beauty-tech publication. Voice: expert but approachable, practical,
India-aware, no hype, no clickbait. Audience: beauty professionals, formulators,
salon owners, and enthusiast consumers.`;

export interface RewrittenTopic {
  title: string;
  angle: string;
}

// Step: turn a market headline into a Cosmetech-specific topic.
export async function rewriteTopic(
  category: string,
  headline: string,
  existingTitles: string[]
): Promise<RewrittenTopic | null> {
  const reply = await ask(
    BRAND_VOICE +
      ` You are the commissioning editor. Given a market news headline, either
propose ONE original ${cfg.site.brand} article inspired by it, or reject it if
it's irrelevant to cosmetics/beauty or too similar to recent articles.
Respond with JSON only:
{"accept": true|false, "title": "...", "angle": "1-2 sentence brief for the writer"}`,
    `Category: ${category}
Market headline: ${headline}
Recent articles (avoid duplicating): ${existingTitles.slice(0, 40).join(" | ") || "none"}`
  );
  const out = parseJson<{ accept: boolean; title?: string; angle?: string }>(reply);
  if (!out.accept || !out.title) return null;
  return { title: out.title.trim(), angle: (out.angle || "").trim() };
}

export interface DraftArticle {
  excerpt: string;
  blocks: ContentBlock[];
  thumbnailPrompt: string;
  tags: string[];
}

// Step: write the full article.
export async function writeArticle(
  title: string,
  angle: string,
  category: string
): Promise<DraftArticle> {
  const reply = await ask(
    BRAND_VOICE +
      ` Write a complete, original 700-1000 word article. Structure it with an
intro, 3-5 H2 sections (H3s allowed), and a short takeaway. Never fabricate
statistics, named studies, or quotes; write from general industry knowledge.
Respond with JSON only, in this exact shape:
{
 "excerpt": "compelling 25-35 word summary",
 "blocks": [{"style": "h2"|"h3"|"normal"|"blockquote", "text": "..."}, ...],
 "thumbnailPrompt": "a rich visual description for an AI image generator: a premium editorial thumbnail for this article, cosmetics/beauty aesthetic, no text in image",
 "tags": ["3-6 short tags"]
}
Each "normal" block is one paragraph. Do not use markdown syntax inside text.`,
    `Article title: ${title}\nCategory: ${category}\nEditor's brief: ${angle}`,
    8000
  );
  const out = parseJson<DraftArticle>(reply);
  if (!out.blocks?.length) throw new Error("Writer returned no content blocks");
  return out;
}

export interface SocialCopy {
  caption: string;
  hook: string;
  slides: string[];
  hashtags: string[];
}

// Step: social caption + carousel slide texts for a published article.
export async function socialCopy(
  title: string,
  excerpt: string,
  url: string
): Promise<SocialCopy> {
  const reply = await ask(
    BRAND_VOICE +
      ` Create Instagram/Facebook content promoting an article. Respond with JSON only:
{
 "hook": "max 8 words, scroll-stopping, for the first slide",
 "slides": ["4-6 short slide texts, max 20 words each, that tease the article's key points"],
 "caption": "80-120 word caption ending with a call to action to read the full article (do not include the URL; it goes in bio/first comment)",
 "hashtags": ["8-12 relevant hashtags without #"]
}`,
    `Article: ${title}\nSummary: ${excerpt}\nURL: ${url}`
  );
  const out = parseJson<SocialCopy>(reply);
  if (!out.caption || !out.slides?.length) throw new Error("Bad social copy");
  return out;
}
