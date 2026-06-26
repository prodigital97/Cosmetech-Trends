import { createClient } from "@sanity/client";
import imageUrlBuilder from "@sanity/image-url";
import { env } from "./env";
import type { Post } from "./types";

export const sanityClient = createClient({
  projectId: env.sanity.projectId,
  dataset: env.sanity.dataset,
  apiVersion: env.sanity.apiVersion,
  // Public dataset → CDN reads, no token needed.
  useCdn: true,
  perspective: "published",
});

const builder = imageUrlBuilder(sanityClient);

function urlForImage(source: unknown): string | null {
  if (!source) return null;
  try {
    return builder.image(source as never).width(1200).fit("max").auto("format").url();
  } catch {
    return null;
  }
}

// We don't know the exact schema up front, so the query is defensive:
// it coalesces across the field names commonly used by Sanity blog
// setups. `rawBody`/`rawImage` are returned untyped and normalised below.
const POST_PROJECTION = /* groq */ `{
  "id": _id,
  "updatedAt": _updatedAt,
  "title": coalesce(title, name, headline, "Untitled"),
  "slug": coalesce(slug.current, slug, _id),
  "publishedAt": coalesce(publishedAt, date, _createdAt),
  "category": coalesce(
    category->title, categories[0]->title, category, categories[0],
    tags[0], null
  ),
  "author": coalesce(author->name, author->title, author, authorName, null),
  "excerpt": coalesce(excerpt, description, summary, subtitle, metaDescription, null),
  "rawImage": coalesce(mainImage, image, coverImage, featuredImage, thumbnail, poster),
  "imageAlt": coalesce(mainImage.alt, image.alt, title, name, "Cosmetech"),
  "rawBody": coalesce(body, content, bodyRaw, articleBody)
}`;

interface RawPost {
  id: string;
  updatedAt: string | null;
  title: string;
  slug: string;
  publishedAt: string | null;
  category: string | null;
  author: string | null;
  excerpt: string | null;
  rawImage: unknown;
  imageAlt: string;
  rawBody: unknown;
}

// Flatten Sanity Portable Text (or a plain string) into readable text.
function portableTextToPlain(body: unknown): string {
  if (!body) return "";
  if (typeof body === "string") return body.trim();
  if (!Array.isArray(body)) return "";
  return body
    .filter((block: any) => block && block._type === "block" && Array.isArray(block.children))
    .map((block: any) =>
      block.children
        .filter((child: any) => child && typeof child.text === "string")
        .map((child: any) => child.text)
        .join("")
    )
    .join("\n\n")
    .trim();
}

function normalise(raw: RawPost): Post {
  return {
    id: raw.id,
    title: raw.title,
    slug: String(raw.slug),
    publishedAt: raw.publishedAt,
    category: raw.category ? String(raw.category) : null,
    author: raw.author ? String(raw.author) : null,
    imageUrl: urlForImage(raw.rawImage),
    imageAlt: raw.imageAlt || raw.title,
    plainBody: portableTextToPlain(raw.rawBody),
    excerpt: raw.excerpt,
    updatedAt: raw.updatedAt,
  };
}

export async function getPosts(limit = 50): Promise<Post[]> {
  const type = env.sanity.postType;
  const query = /* groq */ `*[_type == $type && !(_id in path("drafts.**"))]
    | order(coalesce(publishedAt, date, _createdAt) desc)[0...$limit] ${POST_PROJECTION}`;
  const raw = await sanityClient.fetch<RawPost[]>(query, { type, limit });
  return raw.map(normalise);
}

export async function getPostBySlug(slug: string): Promise<Post | null> {
  const type = env.sanity.postType;
  const query = /* groq */ `*[_type == $type && (slug.current == $slug || slug == $slug)][0] ${POST_PROJECTION}`;
  const raw = await sanityClient.fetch<RawPost | null>(query, { type, slug });
  return raw ? normalise(raw) : null;
}

// Used by the /debug page: returns a raw sample document plus the list of
// document types present, so schema mismatches are easy to spot.
export async function introspect() {
  const types = await sanityClient.fetch<string[]>(
    `array::unique(*[]._type)`
  );
  const sample = await sanityClient.fetch(
    `*[_type == $type] | order(_createdAt desc)[0]`,
    { type: env.sanity.postType }
  );
  const count = await sanityClient.fetch<number>(
    `count(*[_type == $type])`,
    { type: env.sanity.postType }
  );
  return { types, sample, count };
}
