export function log(step: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] [${step}] ${msg}`);
  if (extra !== undefined) console.log(JSON.stringify(extra, null, 2));
}

export function fail(step: string, err: unknown): never {
  console.error(`[${step}] FAILED:`, err instanceof Error ? err.message : err);
  throw err instanceof Error ? err : new Error(String(err));
}
