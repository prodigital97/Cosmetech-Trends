// Social publishing via the Meta Graph API (Instagram Business account +
// Facebook Page). Media must be publicly reachable by Meta, so we host it
// on the Sanity CDN (uploaded as assets) — no extra storage needed.
//
// SOCIAL_MODE=dry (default) skips posting: assets land in agent/out/ and
// the run is logged to the sheet, so you can review before going live.

import { cfg } from "../config";
import { log } from "./log";

const GRAPH = "https://graph.facebook.com/v21.0";

async function graph(path: string, params: Record<string, string>): Promise<any> {
  const body = new URLSearchParams({ ...params, access_token: cfg.social.metaToken });
  const res = await fetch(`${GRAPH}/${path}`, { method: "POST", body });
  const json: any = await res.json();
  if (!res.ok || json.error) {
    throw new Error(`Graph API ${path}: ${JSON.stringify(json.error || json)}`);
  }
  return json;
}

async function waitForContainer(creationId: string): Promise<void> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(
      `${GRAPH}/${creationId}?fields=status_code&access_token=${cfg.social.metaToken}`
    );
    const json: any = await res.json();
    if (json.status_code === "FINISHED") return;
    if (json.status_code === "ERROR") throw new Error("Media container failed processing");
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error("Timed out waiting for media container");
}

export interface PostResult {
  platform: string;
  id: string;
}

export async function postImageToInstagram(
  imageUrl: string,
  caption: string
): Promise<PostResult> {
  const c = await graph(`${cfg.social.igUserId}/media`, {
    image_url: imageUrl,
    caption,
  });
  const pub = await graph(`${cfg.social.igUserId}/media_publish`, {
    creation_id: c.id,
  });
  return { platform: "instagram", id: pub.id };
}

export async function postCarouselToInstagram(
  imageUrls: string[],
  caption: string
): Promise<PostResult> {
  const children: string[] = [];
  for (const url of imageUrls.slice(0, 10)) {
    const c = await graph(`${cfg.social.igUserId}/media`, {
      image_url: url,
      is_carousel_item: "true",
    });
    children.push(c.id);
  }
  const container = await graph(`${cfg.social.igUserId}/media`, {
    media_type: "CAROUSEL",
    children: children.join(","),
    caption,
  });
  const pub = await graph(`${cfg.social.igUserId}/media_publish`, {
    creation_id: container.id,
  });
  return { platform: "instagram", id: pub.id };
}

export async function postReelToInstagram(
  videoUrl: string,
  caption: string
): Promise<PostResult> {
  const c = await graph(`${cfg.social.igUserId}/media`, {
    media_type: "REELS",
    video_url: videoUrl,
    caption,
  });
  await waitForContainer(c.id);
  const pub = await graph(`${cfg.social.igUserId}/media_publish`, {
    creation_id: c.id,
  });
  return { platform: "instagram", id: pub.id };
}

export async function postImageToFacebook(
  imageUrl: string,
  caption: string,
  articleUrl: string
): Promise<PostResult> {
  const res = await graph(`${cfg.social.fbPageId}/photos`, {
    url: imageUrl,
    message: `${caption}\n\nRead more: ${articleUrl}`,
  });
  return { platform: "facebook", id: res.post_id || res.id };
}

export function metaConfigured(): boolean {
  return Boolean(cfg.social.metaToken && (cfg.social.igUserId || cfg.social.fbPageId));
}

export function assertMetaConfig() {
  if (!metaConfigured()) {
    throw new Error(
      "SOCIAL_MODE=meta but META_ACCESS_TOKEN / IG_USER_ID / FB_PAGE_ID are not all set"
    );
  }
  log("social", "Meta credentials present");
}
