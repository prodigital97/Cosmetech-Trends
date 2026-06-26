import { introspect } from "@/lib/sanity";
import { env } from "@/lib/env";

// A simple, unindexed setup-check page. Visit /debug after deploying to
// confirm the app is talking to Sanity and to see the real field names of
// your posts — handy if the document type isn't "post" or fields differ.
export const dynamic = "force-dynamic";

export default async function DebugPage() {
  let data: Awaited<ReturnType<typeof introspect>> | null = null;
  let error: string | null = null;
  try {
    data = await introspect();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <main className="mx-auto max-w-2xl px-5 py-10 text-sm">
      <h1 className="text-xl font-bold text-white">Setup check</h1>

      <section className="mt-5 rounded-xl bg-white/5 p-4">
        <h2 className="font-semibold text-brand-light">Configuration</h2>
        <dl className="mt-2 space-y-1 text-violet-100/80">
          <Row k="Sanity project" v={env.sanity.projectId} />
          <Row k="Dataset" v={env.sanity.dataset} />
          <Row k="Looking for document type" v={env.sanity.postType} />
          <Row k="Read-more base URL" v={env.site.base} />
          <Row k="Post path" v={env.site.postPath} />
          <Row
            k="AI summaries"
            v={env.anthropic.apiKey ? `on (${env.anthropic.model})` : "off — using excerpt fallback"}
          />
          <Row
            k="Revalidation secret"
            v={env.revalidateSecret ? "configured" : "NOT set"}
          />
        </dl>
      </section>

      {error && (
        <section className="mt-5 rounded-xl bg-red-500/15 p-4 text-red-200">
          <h2 className="font-semibold">Could not reach Sanity</h2>
          <p className="mt-1 break-words">{error}</p>
        </section>
      )}

      {data && (
        <>
          <section className="mt-5 rounded-xl bg-white/5 p-4">
            <h2 className="font-semibold text-brand-light">
              Document types found
            </h2>
            <p className="mt-2 text-violet-100/80">
              {data.types?.length ? data.types.join(", ") : "none"}
            </p>
            <p className="mt-2 text-violet-300/70">
              Posts matching “{env.sanity.postType}”: <b>{data.count}</b>
            </p>
            {data.count === 0 && (
              <p className="mt-2 text-amber-300/90">
                No documents match the configured type. Pick the correct type
                from the list above and set NEXT_PUBLIC_SANITY_POST_TYPE in
                Vercel.
              </p>
            )}
          </section>

          <section className="mt-5 rounded-xl bg-white/5 p-4">
            <h2 className="font-semibold text-brand-light">
              Sample document (raw)
            </h2>
            <p className="mt-1 text-violet-300/70">
              Use these field names to confirm the mapping in src/lib/sanity.ts.
            </p>
            <pre className="mt-2 max-h-[50vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/40 p-3 text-xs text-violet-100/80">
              {JSON.stringify(data.sample, null, 2)}
            </pre>
          </section>
        </>
      )}
    </main>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-violet-300/70">{k}</dt>
      <dd className="text-right font-medium text-white">{v}</dd>
    </div>
  );
}
