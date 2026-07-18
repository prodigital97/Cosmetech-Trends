# Cosmetech Trends

An **Inshorts-style web app** for [cosmetech.co.in](https://cosmetech.co.in).

> 🔁 This repo also contains the **Cosmetech Agent** — an autonomous loop that
> researches market news, writes and publishes blog posts with AI thumbnails,
> and promotes them on social media on a schedule. See [`agent/README.md`](agent/README.md).

Every time you publish a post in Sanity, it appears here automatically as a
swipeable card with an **AI-generated short summary**. Readers swipe through
the briefs and tap **"Read full story"** to jump to the full article on your
website. Installable on phones like a real app (PWA).

```
Publish in Sanity  ─►  webhook  ─►  Cosmetech Trends refreshes in seconds
        │                                        │
        └────────── same content ────────────────┘
   (your website and the app read the same Sanity dataset)
```

---

## ⭐ Your question: "the URL should only say Cosmetech Trends, not prodigital97"

**Yes — completely possible.** The GitHub username (`prodigital97`) never appears
in the public URL. The web address comes from **Vercel**, not GitHub. You get to
choose it:

- Free Vercel URL → **`cosmetech-trends.vercel.app`** (you pick the project name)
- Or a custom domain you control → **`trends.cosmetech.co.in`** (recommended)

Just name the Vercel project `cosmetech-trends` during import (Step 2 below).
That's the only place the name is set. GitHub stays private/behind the scenes.

---

## 🚀 One-time setup (about 15 minutes, no coding)

### Step 1 — You already have the code
This repository is the app. It's already pushed to your GitHub branch.

### Step 2 — Deploy on Vercel
1. Go to **[vercel.com](https://vercel.com)** and sign in with GitHub.
2. **Add New → Project**, and import the `cosmetech-trends` repository.
3. In the import screen, set **Project Name** to `cosmetech-trends`
   (this becomes `cosmetech-trends.vercel.app`).
4. Expand **Environment Variables** and add the ones from the table below.
5. Click **Deploy**. Done — you'll get a live URL.

### Step 3 — Environment variables
Add these in Vercel (Step 2.4 above, or later under
**Project → Settings → Environment Variables**). See `.env.example` too.

| Variable | Value | Required? |
|---|---|---|
| `NEXT_PUBLIC_SANITY_PROJECT_ID` | `upki2e2x` | ✅ |
| `NEXT_PUBLIC_SANITY_DATASET` | `production` | ✅ |
| `NEXT_PUBLIC_SANITY_POST_TYPE` | `post` *(change if your type differs — see /debug)* | ✅ |
| `NEXT_PUBLIC_SITE_BASE` | `https://cosmetech.co.in` | ✅ |
| `NEXT_PUBLIC_POST_PATH` | `/blog/` *(the URL prefix of a post on your site)* | ✅ |
| `ANTHROPIC_API_KEY` | your key from [console.anthropic.com](https://console.anthropic.com) | for AI summaries |
| `ANTHROPIC_MODEL` | `claude-haiku-4-5-20251001` | optional |
| `SANITY_REVALIDATE_SECRET` | any long random string you invent | for instant updates |

> Without `ANTHROPIC_API_KEY` the app still works — it falls back to the
> post's own excerpt instead of an AI summary.

### Step 4 — Turn on instant updates (Sanity webhook)
So new posts show up within seconds instead of waiting up to an hour:

1. Go to **[sanity.io/manage](https://sanity.io/manage)** → your **Cosmetech**
   project → **API → Webhooks → Create webhook**.
2. Fill in:
   - **Name:** `Cosmetech Trends refresh`
   - **URL:** `https://cosmetech-trends.vercel.app/api/revalidate?secret=YOUR_SECRET`
     (use the same value you set for `SANITY_REVALIDATE_SECRET`)
   - **Trigger on:** Create, Update, Delete
   - **Filter:** `_type == "post"` (match your post type)
   - **HTTP method:** `POST`
3. Save. Now publishing a post instantly refreshes the app.

### Step 5 (optional) — Use a custom domain
For a `trends.cosmetech.co.in` address:
1. Vercel → **Project → Settings → Domains → Add** → enter `trends.cosmetech.co.in`.
2. Vercel shows a DNS record (a CNAME). Add it in your domain registrar.
3. Update `NEXT_PUBLIC_SITE_BASE` if needed and redeploy.

---

## 🔎 The `/debug` setup-check page

After deploying, open **`https://your-app.vercel.app/debug`**. It shows:
- whether the app can reach Sanity,
- the list of document types in your dataset,
- a raw sample post with its real field names.

If your articles aren't named `post`, or fields differ from the defaults, this
page tells you exactly what to change. Update `NEXT_PUBLIC_SANITY_POST_TYPE`
(and, if needed, the field mapping in `src/lib/sanity.ts`) and redeploy.

---

## 🛠️ How it works (for the curious)

| Piece | File |
|---|---|
| Reads posts from Sanity (schema-flexible queries) | `src/lib/sanity.ts` |
| Generates ~60-word summaries via Claude, cached per revision | `src/lib/summarize.ts` |
| Swipeable full-screen card feed | `src/components/Feed.tsx`, `Card.tsx` |
| Instant refresh on publish (Sanity webhook target) | `src/app/api/revalidate/route.ts` |
| Installable PWA | `public/manifest.webmanifest`, `public/sw.js` |
| Setup-check page | `src/app/debug/page.tsx` |
| All config knobs | `src/lib/env.ts` + environment variables |

- **No content is duplicated.** The app reads the *same* Sanity dataset as your
  website, so the two never drift apart.
- **Summaries are cached** by post id + last-edited time, so Claude is only
  called once per post revision (cheap).
- The app icon (`public/icons/`) is a placeholder — replace with the real
  Cosmetech logo and redeploy. Regenerate placeholders with
  `node scripts/gen-icons.mjs`.

## Local development

```bash
cp .env.example .env.local   # fill in values
npm install
npm run dev                  # http://localhost:3000
```

## Security / upgrades
Built on Next.js 14.2 (latest patched release on that line). To move to Next 16
later, run `npm install next@latest` and test; the App Router code here is
forward-compatible.
