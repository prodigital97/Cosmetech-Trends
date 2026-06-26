import Anthropic from "@anthropic-ai/sdk";
import { unstable_cache } from "next/cache";
import { env } from "./env";
import type { Post, FeedItem } from "./types";

// Roughly Inshorts-length: a punchy ~55-word brief.
const TARGET_WORDS = 60;

function fallbackSummary(post: Post): string {
  const source = (post.excerpt && post.excerpt.trim()) || post.plainBody || post.title;
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length <= TARGET_WORDS) return source.trim();
  return words.slice(0, TARGET_WORDS).join(" ").trim() + "…";
}

async function generateSummary(post: Post): Promise<string> {
  if (!env.anthropic.apiKey) return fallbackSummary(post);

  const body = (post.plainBody || post.excerpt || "").slice(0, 6000);
  if (!body.trim()) return fallbackSummary(post);

  try {
    const anthropic = new Anthropic({ apiKey: env.anthropic.apiKey });
    const message = await anthropic.messages.create({
      model: env.anthropic.model,
      max_tokens: 200,
      system:
        "You write crisp, neutral news briefs in the style of the Inshorts app. " +
        "Summarise the article in about 55-60 words as a single paragraph. " +
        "No preamble, no headline, no markdown, no first person. Just the brief.",
      messages: [
        {
          role: "user",
          content: `Title: ${post.title}\n\nArticle:\n${body}`,
        },
      ],
    });
    const text = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join(" ")
      .trim();
    return text || fallbackSummary(post);
  } catch (err) {
    console.error("Summary generation failed; using fallback.", err);
    return fallbackSummary(post);
  }
}

// Cache each summary by post id + last-updated timestamp so we only pay
// for generation once per published revision. When the post is edited in
// Sanity, _updatedAt changes and a fresh summary is produced.
function summarizePost(post: Post): Promise<string> {
  const key = `summary:${post.id}:${post.updatedAt ?? "0"}`;
  return unstable_cache(() => generateSummary(post), [key], {
    tags: ["summaries", `post:${post.id}`],
    revalidate: false,
  })();
}

export async function toFeedItems(posts: Post[]): Promise<FeedItem[]> {
  // Summaries are independent → generate them concurrently.
  const summaries = await Promise.all(posts.map((p) => summarizePost(p)));
  return posts.map((post, i) => ({ ...post, summary: summaries[i] }));
}
