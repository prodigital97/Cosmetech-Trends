"use client";

import { useEffect, useRef, useState } from "react";
import type { FeedItem } from "@/lib/types";
import { Card } from "./Card";

export function Feed({ items }: { items: FeedItem[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [showHint, setShowHint] = useState(true);

  // Track which card is in view to drive the progress dots.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onScroll = () => {
      const idx = Math.round(el.scrollTop / el.clientHeight);
      setActive(idx);
      if (el.scrollTop > 40) setShowHint(false);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="relative">
      {/* Brand bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-center pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="rounded-full bg-black/40 px-4 py-1.5 text-sm font-semibold tracking-wide text-white backdrop-blur">
          Cosmetech <span className="text-brand-light">Trends</span>
        </span>
      </header>

      {/* Progress dots */}
      {items.length > 1 && (
        <div className="pointer-events-none absolute right-2 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-1.5">
          {items.slice(0, 12).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 w-1.5 rounded-full transition ${
                i === active ? "bg-brand-light" : "bg-white/25"
              }`}
            />
          ))}
        </div>
      )}

      <div ref={containerRef} className="feed">
        {items.map((item) => (
          <Card key={item.id} item={item} />
        ))}
      </div>

      {/* Swipe hint */}
      {showHint && items.length > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center">
          <span className="animate-bounce rounded-full bg-black/40 px-3 py-1 text-xs text-white/80 backdrop-blur">
            Swipe up for more ↑
          </span>
        </div>
      )}
    </div>
  );
}
