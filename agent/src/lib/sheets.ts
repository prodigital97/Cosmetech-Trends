// Minimal Google Sheets client using a service account.
// The spreadsheet acts as the pipeline's database and your control panel:
//   Topics tab    — every researched topic + its status through the pipeline
//   SocialLog tab — every social post made (or generated in dry-run)

import { JWT } from "google-auth-library";
import { cfg } from "../config";
import { log } from "./log";

const API = "https://sheets.googleapis.com/v4/spreadsheets";

export const TOPIC_HEADERS = [
  "Date",
  "Category",
  "SourceHeadline",
  "SourceLink",
  "RewrittenTitle",
  "Slug",
  "Status", // researched → written → published | failed:<reason>
  "SanityId",
  "ArticleUrl",
] as const;

export const SOCIAL_HEADERS = [
  "Date",
  "Slug",
  "ArticleUrl",
  "Format", // image | carousel | video
  "Platforms",
  "Caption",
  "MediaUrls",
  "Status", // posted | dry-run | failed:<reason>
] as const;

let jwt: JWT | null = null;

function client(): JWT {
  if (!jwt) {
    const { client_email, private_key } = cfg.sheets.credentials;
    jwt = new JWT({
      email: client_email,
      key: private_key,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
  }
  return jwt;
}

async function call(path: string, init?: RequestInit): Promise<any> {
  const { token } = await client().getAccessToken();
  const res = await fetch(`${API}/${cfg.sheets.spreadsheetId}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Sheets API ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

// Create the tab (with header row) if it doesn't exist yet.
export async function ensureTab(title: string, headers: readonly string[]) {
  const meta = await call("?fields=sheets.properties.title");
  const exists = (meta.sheets || []).some(
    (s: any) => s.properties?.title === title
  );
  if (exists) return;
  log("sheets", `Creating tab "${title}"`);
  await call(":batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      requests: [{ addSheet: { properties: { title } } }],
    }),
  });
  await call(`/values/${encodeURIComponent(title)}!A1:append?valueInputOption=RAW`, {
    method: "POST",
    body: JSON.stringify({ values: [headers] }),
  });
}

export async function appendRows(tab: string, rows: string[][]) {
  if (!rows.length) return;
  await call(
    `/values/${encodeURIComponent(tab)}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: rows }) }
  );
}

export async function readRows(tab: string): Promise<string[][]> {
  const data = await call(`/values/${encodeURIComponent(tab)}!A:Z`);
  return (data.values || []) as string[][];
}

// Update a single row (1-indexed, including header row) in a tab.
export async function updateRow(tab: string, rowIndex: number, values: string[]) {
  await call(
    `/values/${encodeURIComponent(tab)}!A${rowIndex}?valueInputOption=RAW`,
    { method: "PUT", body: JSON.stringify({ values: [values] }) }
  );
}
