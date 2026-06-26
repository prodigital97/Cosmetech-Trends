import { getPosts } from "@/lib/sanity";
import { toFeedItems } from "@/lib/summarize";
import { Feed } from "@/components/Feed";

// Incrementally regenerate hourly as a safety net; the Sanity webhook
// (see /api/revalidate) refreshes instantly on publish.
export const revalidate = 3600;

export default async function Home() {
  let items;
  try {
    const posts = await getPosts(50);
    items = await toFeedItems(posts);
  } catch (err) {
    console.error("Failed to load feed:", err);
    return <ErrorState />;
  }

  if (!items.length) return <EmptyState />;

  return (
    <main>
      <Feed items={items} />
    </main>
  );
}

function EmptyState() {
  return (
    <main className="flex h-[100dvh] flex-col items-center justify-center px-8 text-center">
      <h1 className="text-2xl font-bold text-white">
        Cosmetech <span className="text-brand-light">Trends</span>
      </h1>
      <p className="mt-3 max-w-xs text-violet-200/70">
        No stories yet. Publish a post in Sanity and it’ll appear here within
        seconds.
      </p>
      <a href="/debug" className="mt-6 text-sm text-brand-light underline">
        Open the setup check
      </a>
    </main>
  );
}

function ErrorState() {
  return (
    <main className="flex h-[100dvh] flex-col items-center justify-center px-8 text-center">
      <h1 className="text-2xl font-bold text-white">
        Cosmetech <span className="text-brand-light">Trends</span>
      </h1>
      <p className="mt-3 max-w-xs text-violet-200/70">
        We couldn’t reach the content source. Check the configuration.
      </p>
      <a href="/debug" className="mt-6 text-sm text-brand-light underline">
        Open the setup check
      </a>
    </main>
  );
}
