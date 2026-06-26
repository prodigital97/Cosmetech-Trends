import Image from "next/image";
import type { FeedItem } from "@/lib/types";
import { postUrl } from "@/lib/env";

function formatDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function Card({ item }: { item: FeedItem }) {
  const href = postUrl(item.slug);
  const meta = [item.category, formatDate(item.publishedAt)]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="card-snap relative flex h-[100dvh] w-full flex-col">
      {/* Top half: hero image */}
      <div className="relative h-[42%] w-full shrink-0 overflow-hidden bg-brand-dark">
        {item.imageUrl ? (
          <Image
            src={item.imageUrl}
            alt={item.imageAlt}
            fill
            sizes="100vw"
            className="object-cover"
            priority={false}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand to-brand-dark">
            <span className="text-2xl font-bold tracking-wide text-white/90">
              Cosmetech
            </span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0b0612] to-transparent" />
        {meta && (
          <span className="absolute left-4 top-4 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white backdrop-blur">
            {meta}
          </span>
        )}
      </div>

      {/* Bottom half: brief */}
      <div className="flex min-h-0 flex-1 flex-col px-5 pb-7 pt-3">
        <h2 className="clamp-3 text-[1.55rem] font-bold leading-tight text-white">
          {item.title}
        </h2>

        <p className="clamp-6 mt-3 text-[1.02rem] leading-relaxed text-violet-100/85">
          {item.summary}
        </p>

        <div className="mt-auto pt-4">
          {item.author && (
            <p className="mb-3 text-xs text-violet-300/70">
              By {item.author}
            </p>
          )}
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-brand/30 transition active:scale-[0.98]"
          >
            Read full story on cosmetech.co.in
            <span aria-hidden>→</span>
          </a>
        </div>
      </div>
    </article>
  );
}
