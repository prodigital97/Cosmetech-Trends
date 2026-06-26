// Shape of a post as consumed by the UI. The Sanity layer normalises the
// raw document into this regardless of small schema differences.

export interface Post {
  id: string;
  title: string;
  slug: string;
  publishedAt: string | null;
  category: string | null;
  author: string | null;
  imageUrl: string | null;
  imageAlt: string;
  // Plain-text extraction of the body, used as the AI summary source and
  // as a non-AI fallback excerpt.
  plainBody: string;
  // Whatever excerpt the CMS already stores, if any.
  excerpt: string | null;
  updatedAt: string | null;
}

// A post plus its (possibly AI-generated) short summary, ready to render.
export interface FeedItem extends Post {
  summary: string;
}
