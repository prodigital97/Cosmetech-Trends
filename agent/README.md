# Cosmetech Agent 🔁

An autonomous content system for **cosmetech.co.in**, living in this `agent/`
folder. Two loops:

### Loop 1 — Daily blog loop
```
Site categories (from Sanity)
   → scan market news per category (Google News, free)
   → log every topic to your Google Sheet          [Topics tab]
   → rewrite each topic specifically for Cosmetech  (Claude)
   → write the full 700-1000 word article           (Claude)
   → generate the thumbnail                         (Gemini or GPT)
   → publish to Sanity with all fields filled
       = article is LIVE on cosmetech.co.in (your Vercel site reads Sanity)
       = Cosmetech Trends app updates within seconds (webhook)
   → repeat for every topic (capped per run)
```

### Loop 2 — Social loop (every 4-6 hours)
```
Recent published articles
   → pick the one promoted least
   → write caption + hooks                          (Claude)
   → build a Carousel / Image / Video (rotates each run)
   → post to Instagram + Facebook (Meta API)
   → log to your Google Sheet                       [SocialLog tab]
```

**One clarification on "upload via Vercel":** articles aren't uploaded *to*
Vercel — they're published *to Sanity*, which is the content database your
Vercel-hosted site reads. Publishing to Sanity **is** what makes the article
appear on the website, automatically. Same mechanism you use when publishing
manually in Sanity Studio.

---

## ⏰ Setting the time interval (your requirement)

Both loops run on GitHub Actions schedules — free, no server needed, and the
interval is a one-line edit:

| Loop | File | Line to edit | Current |
|---|---|---|---|
| Blog | `.github/workflows/daily-blog.yml` | `cron: "0 3 * * *"` | daily 8:30 AM IST |
| Social | `.github/workflows/social-posts.yml` | `cron: "0 */5 * * *"` | every 5 hours |

Cron is in UTC (IST = UTC+5:30). Each file has examples in its header
comment. You can also trigger either loop manually anytime:
**GitHub → Actions → pick the workflow → Run workflow** (with an optional
dry-run checkbox).

---

## 🔑 One-time setup

### 1. Google Sheet
1. Create a blank Google Sheet, copy its ID from the URL
   (`docs.google.com/spreadsheets/d/`**`THIS_LONG_ID`**`/edit`).
2. Create a service account: [console.cloud.google.com](https://console.cloud.google.com)
   → new project → "APIs & Services" → enable **Google Sheets API** →
   "Credentials" → **Create credentials → Service account** → done →
   open it → **Keys → Add key → JSON** (downloads a file).
3. Share the sheet with the service account's email (it's in the JSON,
   like `xxx@yyy.iam.gserviceaccount.com`) as **Editor**.
4. The agent creates the `Topics` and `SocialLog` tabs automatically.

### 2. Sanity write token
[sanity.io/manage](https://sanity.io/manage) → your Cosmetech project →
**API → Tokens → Add token** → name `agent`, role **Editor**. Copy it.

### 3. AI keys
- **Claude** (writing): [console.anthropic.com](https://console.anthropic.com)
- **Gemini** (thumbnails, default): [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
  — or use OpenAI instead (set repo variable `IMAGE_PROVIDER=openai`).

### 4. Add them to GitHub
Repo → **Settings → Secrets and variables → Actions**:

**Secrets** (required): `SANITY_WRITE_TOKEN`, `ANTHROPIC_API_KEY`,
`GEMINI_API_KEY` (or `OPENAI_API_KEY`), `GOOGLE_SHEET_ID`,
`GOOGLE_SERVICE_ACCOUNT_JSON` (paste the whole JSON file's contents).

**Secrets** (only when going live on social): `META_ACCESS_TOKEN`,
`IG_USER_ID`, `FB_PAGE_ID`.

**Variables** (optional overrides): `SANITY_POST_TYPE`, `POST_PATH`,
`IMAGE_PROVIDER`, `MAX_POSTS_PER_RUN`, `NEWS_PER_CATEGORY`,
`SOCIAL_MODE`, `SOCIAL_FORMATS`.

### 5. Social (Meta) — when you're ready to go live
The social loop starts in **dry-run mode**: it generates the carousel/image/
video + caption and attaches them to the workflow run as downloadable
artifacts, and logs to the sheet — but doesn't post. To go live:
1. You need an **Instagram Business/Creator account** linked to a
   **Facebook Page**.
2. Create an app at [developers.facebook.com](https://developers.facebook.com),
   get a long-lived Page access token with `instagram_content_publish`,
   `pages_manage_posts` permissions. Grab your IG user ID and FB Page ID.
3. Add the three secrets above and set repo **Variable** `SOCIAL_MODE=meta`.

---

## 🧪 Test it safely (recommended first step)

Run with the **dry-run** option checked (GitHub → Actions → workflow →
Run workflow): no sheet writes, no publishing, no posting. The generated
articles (JSON), thumbnails and social media assets are attached to the
run as artifacts so you can review quality before going live.

Local test: `cd agent && npm install`, fill `.env` from `.env.example`
(keep `DRY_RUN=1`), then `npm run blog` or `npm run social`
(export the vars first, e.g. `set -a; . ./.env; set +a`).

---

## 🎛️ Quality & safety design

- **Volume cap**: `MAX_POSTS_PER_RUN` (default 3) — the agent never floods
  the site, however much news it finds.
- **Dedup**: headlines already in the sheet are skipped; slugs already in
  Sanity are skipped; recent titles are shown to the editor step so it
  avoids near-duplicates.
- **Editorial gate**: Claude acts as commissioning editor and *rejects*
  headlines irrelevant to cosmetics/beauty rather than forcing a post.
- **Original content**: only public headlines are used as research signals;
  article bodies are never scraped or spun. Claude is instructed to never
  fabricate statistics or quotes.
- **Everything is auditable in the Sheet**: every topic's status
  (researched / rejected / duplicate / writing / published / failed:reason)
  and every social post are rows you can read — and the sheet is also the
  agent's memory between runs.
- **Failure isolation**: one bad article doesn't stop the loop; it's marked
  `failed:<reason>` in the sheet and the run continues.

## 📁 Code map

| Piece | File |
|---|---|
| All knobs/env | `src/config.ts` |
| Google Sheets client | `src/lib/sheets.ts` |
| Sanity read/write + Portable Text | `src/lib/sanity.ts` |
| Claude prompts (editor/writer/social) | `src/lib/claude.ts` |
| News research (Google News RSS) | `src/lib/news.ts` |
| Gemini/OpenAI image generation | `src/lib/images.ts` |
| Branded carousel/image compositor | `src/lib/visuals.ts` |
| Slideshow video (ffmpeg) | `src/lib/video.ts` |
| Meta (IG/FB) posting | `src/lib/social.ts` |
| Blog loop orchestrator | `src/pipeline/blog.ts` |
| Social loop orchestrator | `src/pipeline/social.ts` |
| Schedules | `../.github/workflows/*.yml` |
