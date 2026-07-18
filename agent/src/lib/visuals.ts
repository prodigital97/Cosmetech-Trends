// Branded social visuals: crisp text is overlaid with SVG via sharp
// (AI image models are unreliable at rendering text). The AI-generated
// artwork is used as the backdrop.

import sharp from "sharp";
import { cfg } from "../config";

const W = 1080;
const H = 1350; // 4:5 portrait, best feed real estate on IG/FB

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Greedy word-wrap for the SVG overlay.
function wrap(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > maxChars && line) {
      lines.push(line.trim());
      line = w;
    } else {
      line = `${line} ${w}`;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

function slideSvg(opts: {
  kicker: string;
  text: string;
  footer: string;
  big: boolean;
}): Buffer {
  const size = opts.big ? 72 : 54;
  const maxChars = opts.big ? 22 : 30;
  const lines = wrap(opts.text, maxChars);
  const lineHeight = size * 1.25;
  const blockH = lines.length * lineHeight;
  const startY = (H - blockH) / 2 + size * 0.8;

  const textEls = lines
    .map(
      (l, i) =>
        `<text x="80" y="${startY + i * lineHeight}" font-family="Georgia, 'Times New Roman', serif" font-size="${size}" font-weight="bold" fill="#ffffff">${escapeXml(l)}</text>`
    )
    .join("");

  return Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${W}" height="${H}" fill="rgba(11,6,18,0.55)"/>
  <rect x="0" y="0" width="${W}" height="6" fill="#a78bfa"/>
  <text x="80" y="140" font-family="Arial, sans-serif" font-size="30" font-weight="bold" letter-spacing="4" fill="#a78bfa">${escapeXml(opts.kicker.toUpperCase())}</text>
  ${textEls}
  <text x="80" y="${H - 90}" font-family="Arial, sans-serif" font-size="30" fill="#e9d5ff">${escapeXml(opts.footer)}</text>
</svg>`);
}

// Compose one slide: AI artwork as background + dark overlay + text.
async function composeSlide(
  background: Buffer,
  opts: { kicker: string; text: string; footer: string; big: boolean }
): Promise<Buffer> {
  const bg = await sharp(background).resize(W, H, { fit: "cover" }).toBuffer();
  return sharp(bg)
    .composite([{ input: slideSvg(opts), top: 0, left: 0 }])
    .png()
    .toBuffer();
}

export interface CarouselInput {
  hook: string;
  slides: string[];
  category: string;
  background: Buffer;
}

// Slide 1: hook. Middle: content points. Last: CTA.
export async function buildCarousel(input: CarouselInput): Promise<Buffer[]> {
  const footer = `${cfg.site.brand} Trends · ${cfg.site.base.replace("https://", "")}`;
  const out: Buffer[] = [];
  out.push(
    await composeSlide(input.background, {
      kicker: input.category,
      text: input.hook,
      footer,
      big: true,
    })
  );
  for (const [i, s] of input.slides.entries()) {
    out.push(
      await composeSlide(input.background, {
        kicker: `${i + 1} / ${input.slides.length}`,
        text: s,
        footer,
        big: false,
      })
    );
  }
  out.push(
    await composeSlide(input.background, {
      kicker: "Read the full story",
      text: "Link in bio → cosmetech.co.in",
      footer,
      big: true,
    })
  );
  return out;
}

// Single-image post: hook over artwork.
export async function buildSingleImage(input: {
  hook: string;
  category: string;
  background: Buffer;
}): Promise<Buffer> {
  return composeSlide(input.background, {
    kicker: input.category,
    text: input.hook,
    footer: `${cfg.site.brand} Trends · ${cfg.site.base.replace("https://", "")}`,
    big: true,
  });
}
