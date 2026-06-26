// Centralised, typed access to environment configuration with sensible
// defaults so the app still builds (and shows a helpful debug page) even
// before every value is wired up in Vercel.

export const env = {
  sanity: {
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "upki2e2x",
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || "production",
    apiVersion: process.env.NEXT_PUBLIC_SANITY_API_VERSION || "2024-01-01",
    postType: process.env.NEXT_PUBLIC_SANITY_POST_TYPE || "post",
  },
  site: {
    base: (process.env.NEXT_PUBLIC_SITE_BASE || "https://cosmetech.co.in").replace(
      /\/$/,
      ""
    ),
    postPath: process.env.NEXT_PUBLIC_POST_PATH || "/blog/",
  },
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY || "",
    model: process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001",
  },
  revalidateSecret: process.env.SANITY_REVALIDATE_SECRET || "",
} as const;

// Build the public "read more" URL for a given post slug.
export function postUrl(slug: string): string {
  const path = env.site.postPath.startsWith("/")
    ? env.site.postPath
    : `/${env.site.postPath}`;
  return `${env.site.base}${path}${slug}`;
}
