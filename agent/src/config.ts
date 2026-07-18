// All configuration for the agent, sourced from environment variables.
// See ../.env.example and the README for what each one does.

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

function num(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

export const cfg = {
  // Nothing external is written when true: no sheet writes, no Sanity
  // publish, no social posts. Generated content is saved under out/.
  dryRun: process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true",

  sanity: {
    projectId: process.env.SANITY_PROJECT_ID || "upki2e2x",
    dataset: process.env.SANITY_DATASET || "production",
    apiVersion: "2024-01-01",
    // Editor token from sanity.io/manage → API → Tokens. Needed to publish.
    get writeToken() {
      return req("SANITY_WRITE_TOKEN");
    },
    postType: process.env.SANITY_POST_TYPE || "post",
    // Field names on the post document. Adjust if /debug on the Trends app
    // shows different names.
    fields: {
      title: process.env.SANITY_FIELD_TITLE || "title",
      slug: process.env.SANITY_FIELD_SLUG || "slug",
      excerpt: process.env.SANITY_FIELD_EXCERPT || "excerpt",
      body: process.env.SANITY_FIELD_BODY || "body",
      image: process.env.SANITY_FIELD_IMAGE || "mainImage",
      publishedAt: process.env.SANITY_FIELD_PUBLISHED_AT || "publishedAt",
      categories: process.env.SANITY_FIELD_CATEGORIES || "categories",
    },
    categoryType: process.env.SANITY_CATEGORY_TYPE || "category",
  },

  site: {
    base: (process.env.SITE_BASE || "https://cosmetech.co.in").replace(/\/$/, ""),
    postPath: process.env.POST_PATH || "/blog/",
    brand: "Cosmetech",
  },

  anthropic: {
    get apiKey() {
      return req("ANTHROPIC_API_KEY");
    },
    // Strong model for long-form writing; summaries/captions also fine.
    model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5",
  },

  // Thumbnail / social image generation. provider: "gemini" | "openai"
  images: {
    provider: (process.env.IMAGE_PROVIDER || "gemini") as "gemini" | "openai",
    geminiKey: process.env.GEMINI_API_KEY || "",
    geminiModel: process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image",
    openaiKey: process.env.OPENAI_API_KEY || "",
    openaiModel: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
  },

  sheets: {
    // The spreadsheet's ID (from its URL). Tabs are created automatically.
    get spreadsheetId() {
      return req("GOOGLE_SHEET_ID");
    },
    // Service-account JSON (raw or base64). Share the sheet with the
    // service account's email as Editor.
    get credentials(): { client_email: string; private_key: string } {
      const raw = req("GOOGLE_SERVICE_ACCOUNT_JSON");
      const text = raw.trim().startsWith("{")
        ? raw
        : Buffer.from(raw, "base64").toString("utf8");
      const json = JSON.parse(text);
      return { client_email: json.client_email, private_key: json.private_key };
    },
    topicsTab: "Topics",
    socialTab: "SocialLog",
  },

  pipeline: {
    // How many fresh news headlines to consider per category per run.
    newsPerCategory: num("NEWS_PER_CATEGORY", 5),
    // How many blog posts to actually write+publish per run (across all
    // categories). Keeps cost + content volume predictable.
    maxPostsPerRun: num("MAX_POSTS_PER_RUN", 3),
    // Region hint for news search.
    newsLocale: process.env.NEWS_LOCALE || "en-IN",
  },

  social: {
    // "dry" writes assets to out/ and logs to the sheet without posting.
    // "meta" posts to Instagram + Facebook via the Graph API.
    mode: (process.env.SOCIAL_MODE || "dry") as "dry" | "meta",
    metaToken: process.env.META_ACCESS_TOKEN || "",
    igUserId: process.env.IG_USER_ID || "",
    fbPageId: process.env.FB_PAGE_ID || "",
    // Rotation of formats across runs.
    formats: (process.env.SOCIAL_FORMATS || "carousel,image,video")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean) as Array<"carousel" | "image" | "video">,
    videoEnabled: process.env.VIDEO_ENABLED !== "0",
    // Only promote articles published within this many days.
    maxArticleAgeDays: num("SOCIAL_MAX_AGE_DAYS", 14),
  },
} as const;

export type Cfg = typeof cfg;
