// AI image generation for thumbnails and social visuals.
// Provider is switchable via IMAGE_PROVIDER: "gemini" (default) or "openai".

import { cfg } from "../config";
import { log } from "./log";

export async function generateImage(prompt: string): Promise<Buffer> {
  if (cfg.images.provider === "openai") return openaiImage(prompt);
  return geminiImage(prompt);
}

async function geminiImage(prompt: string): Promise<Buffer> {
  if (!cfg.images.geminiKey) throw new Error("GEMINI_API_KEY not set");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.images.geminiModel}:generateContent?key=${cfg.images.geminiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"] },
    }),
  });
  if (!res.ok) throw new Error(`Gemini image API ${res.status}: ${await res.text()}`);
  const json: any = await res.json();
  const part = json?.candidates?.[0]?.content?.parts?.find(
    (p: any) => p.inlineData?.data
  );
  if (!part) throw new Error("Gemini returned no image data");
  return Buffer.from(part.inlineData.data, "base64");
}

async function openaiImage(prompt: string): Promise<Buffer> {
  if (!cfg.images.openaiKey) throw new Error("OPENAI_API_KEY not set");
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.images.openaiKey}`,
    },
    body: JSON.stringify({
      model: cfg.images.openaiModel,
      prompt,
      size: "1536x1024",
      n: 1,
    }),
  });
  if (!res.ok) throw new Error(`OpenAI image API ${res.status}: ${await res.text()}`);
  const json: any = await res.json();
  const b64 = json?.data?.[0]?.b64_json;
  if (!b64) throw new Error("OpenAI returned no image data");
  return Buffer.from(b64, "base64");
}

// Thumbnail prompt template shared by both providers.
export function thumbnailPrompt(articlePrompt: string): string {
  return (
    `Premium editorial blog thumbnail, 3:2 landscape. ${articlePrompt}. ` +
    `Clean modern cosmetics-industry aesthetic, soft studio lighting, ` +
    `rich purple accent tones, high detail, no text, no words, no logos, no watermarks.`
  );
}

export async function generateWithRetry(prompt: string, tries = 2): Promise<Buffer> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await generateImage(prompt);
    } catch (err) {
      lastErr = err;
      log("images", `Generation attempt ${i + 1} failed, ${i + 1 < tries ? "retrying" : "giving up"}`);
      if (i + 1 < tries) await new Promise((r) => setTimeout(r, 3000));
    }
  }
  throw lastErr;
}
