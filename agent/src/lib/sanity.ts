// Sanity read + write layer for the agent.
// Publishing a document here is what "uploads the article to the website":
// cosmetech.co.in and the Cosmetech Trends app both read this dataset.

import { createClient } from "@sanity/client";
import { randomBytes } from "node:crypto";
import { cfg } from "../config";
import { log } from "./log";

export const sanity = createClient({
  projectId: cfg.sanity.projectId,
  dataset: cfg.sanity.dataset,
  apiVersion: cfg.sanity.apiVersion,
  token: cfg.sanity.writeToken,
  useCdn: false,
});

const key = () => randomBytes(6).toString("hex");

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export interface SiteCategory {
  title: string;
  // Set when the site models categories as reference documents.
  id?: string;
}

// Discover the categories used on the site. Prefers real category
// documents; falls back to distinct string values found on posts.
export async function getCategories(): Promise<SiteCategory[]> {
  const docs = await sanity.fetch<{ _id: string; title: string }[]>(
    `*[_type == $t && !(_id in path("drafts.**")) && defined(title)]{_id, title}`,
    { t: cfg.sanity.categoryType }
  );
  if (docs.length) {
    return docs.map((d) => ({ title: d.title, id: d._id }));
  }
  const strings = await sanity.fetch<string[]>(
    `array::unique(*[_type == $t][].${cfg.sanity.fields.categories}[])`,
    { t: cfg.sanity.postType }
  );
  return (strings || [])
    .filter((s): s is string => typeof s === "string" && !!s)
    .map((title) => ({ title }));
}

export async function slugExists(slug: string): Promise<boolean> {
  const f = cfg.sanity.fields;
  const n = await sanity.fetch<number>(
    `count(*[_type == $t && (${f.slug}.current == $s || ${f.slug} == $s)])`,
    { t: cfg.sanity.postType, s: slug }
  );
  return n > 0;
}

export async function existingTitles(limit = 200): Promise<string[]> {
  const f = cfg.sanity.fields;
  return sanity.fetch<string[]>(
    `*[_type == $t && !(_id in path("drafts.**"))] | order(_createdAt desc)[0...$l].${f.title}`,
    { t: cfg.sanity.postType, l: limit }
  );
}

export async function uploadImage(
  buf: Buffer,
  filename: string
): Promise<{ assetId: string; url: string }> {
  const asset = await sanity.assets.upload("image", buf, {
    filename,
    contentType: "image/png",
  });
  return { assetId: asset._id, url: asset.url };
}

// Simple markdown-ish blocks → Sanity Portable Text.
export interface ContentBlock {
  style: "h2" | "h3" | "normal" | "blockquote";
  text: string;
}

function toPortableText(blocks: ContentBlock[]) {
  return blocks.map((b) => ({
    _type: "block",
    _key: key(),
    style: b.style,
    markDefs: [],
    children: [{ _type: "span", _key: key(), text: b.text, marks: [] }],
  }));
}

export interface NewPost {
  title: string;
  slug: string;
  excerpt: string;
  blocks: ContentBlock[];
  imageAssetId: string | null;
  imageAlt: string;
  category: SiteCategory | null;
}

// Detect how an existing post stores its category field so we mimic the
// same shape (array of references vs array of strings vs single value).
async function categoryValue(cat: SiteCategory | null): Promise<unknown> {
  if (!cat) return undefined;
  const f = cfg.sanity.fields;
  const sample = await sanity.fetch<unknown>(
    `*[_type == $t && defined(${f.categories})][0].${f.categories}`,
    { t: cfg.sanity.postType }
  );
  const ref = cat.id
    ? { _type: "reference", _ref: cat.id, _key: key() }
    : null;
  if (Array.isArray(sample)) {
    const first = sample[0] as any;
    if (first && typeof first === "object" && first._ref) return ref ? [ref] : undefined;
    return [cat.title];
  }
  if (sample && typeof sample === "object" && (sample as any)._ref) {
    return cat.id ? { _type: "reference", _ref: cat.id } : undefined;
  }
  if (typeof sample === "string") return cat.title;
  // No existing posts to learn from: prefer a reference when we have one.
  return ref ? [ref] : cat.title;
}

export async function publishPost(post: NewPost): Promise<{ id: string }> {
  const f = cfg.sanity.fields;
  const doc: Record<string, unknown> = {
    _type: cfg.sanity.postType,
    [f.title]: post.title,
    [f.slug]: { _type: "slug", current: post.slug },
    [f.excerpt]: post.excerpt,
    [f.body]: toPortableText(post.blocks),
    [f.publishedAt]: new Date().toISOString(),
  };
  if (post.imageAssetId) {
    doc[f.image] = {
      _type: "image",
      alt: post.imageAlt,
      asset: { _type: "reference", _ref: post.imageAssetId },
    };
  }
  const catVal = await categoryValue(post.category);
  if (catVal !== undefined) doc[f.categories] = catVal;

  const created = await sanity.create(doc as any);
  log("sanity", `Published "${post.title}" as ${created._id}`);
  return { id: created._id };
}

// Recent published posts (used by the social loop).
export interface RecentPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  publishedAt: string | null;
  imageUrl: string | null;
}

export async function recentPosts(days: number): Promise<RecentPost[]> {
  const f = cfg.sanity.fields;
  const since = new Date(Date.now() - days * 864e5).toISOString();
  return sanity.fetch<RecentPost[]>(
    `*[_type == $t && !(_id in path("drafts.**"))
       && coalesce(${f.publishedAt}, _createdAt) > $since]
     | order(coalesce(${f.publishedAt}, _createdAt) desc)[0...50]{
      "id": _id,
      "title": coalesce(${f.title}, "Untitled"),
      "slug": coalesce(${f.slug}.current, ${f.slug}, _id),
      "excerpt": coalesce(${f.excerpt}, null),
      "publishedAt": coalesce(${f.publishedAt}, _createdAt),
      "imageUrl": ${f.image}.asset->url
    }`,
    { t: cfg.sanity.postType, since }
  );
}
