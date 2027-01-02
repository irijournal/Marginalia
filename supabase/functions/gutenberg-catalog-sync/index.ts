import { createClient } from "npm:@supabase/supabase-js@2";

type BookRow = {
  id: number; title: string; authors: string[]; subjects: string[];
  bookshelves: string[]; languages: string[]; download_count: number;
};
const splitList = (value: string | undefined) =>
  (value ?? "").split(";").map((part) => part.trim()).filter(Boolean).slice(0, 40);
const normalizeHeader = (value: string) =>
  value.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return Response.json({ error: "POST required" }, { status: 405 });
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return Response.json({ error: "Catalogue sync is not configured." }, { status: 500 });
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = req.headers.get("x-gutenberg-sync-token");
  if (!token) return Response.json({ error: "Sync authorization required." }, { status: 401 });
  const { data: gate, error: lockError } = await db.rpc("begin_gutenberg_catalog_sync", { p_token: token });
  if (lockError) return Response.json({ error: "Could not acquire catalogue sync lock." }, { status: 500 });
  if (gate === "unauthorized") return Response.json({ error: "Sync authorization failed." }, { status: 401 });
  if (gate !== "started") return Response.json({ ok: true, skipped: true, reason: "A recent or active sync already exists." });

  let processed = 0;
  try {
    const response = await fetch("https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv", {
      signal: AbortSignal.timeout(90_000),
      headers: { "user-agent": "Marginalia/1.0 (catalogue metadata sync)" },
    });
    if (!response.ok || !response.body) throw new Error(`Project Gutenberg catalogue returned HTTP ${response.status}.`);
    const length = Number(response.headers.get("content-length") || 0);
    if (length > 100_000_000) throw new Error("Catalogue file exceeded the 100 MB safety limit.");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let headers: string[] | null = null;
    let row: string[] = [], field = "", quoted = false, pendingQuote = false;
    let batch: BookRow[] = [];
    let columns: Record<string, number> = {};
    const flush = async () => {
      if (!batch.length) return;
      const size = batch.length;
      const { error } = await db.rpc("upsert_gutenberg_batch", { p_books: batch });
      if (error) throw new Error(error.message);
      processed += size;
      batch = [];
    };
    const acceptRow = async (values: string[]) => {
      if (!headers) {
        headers = values.map(normalizeHeader);
        const find = (...keys: string[]) => headers!.findIndex((key) => keys.includes(key));
        columns = {
          id: find("text", "textno", "ebookno", "id"), type: find("type"), title: find("title"),
          language: find("language", "languages"), authors: find("authors", "author"),
          subjects: find("subjects", "subject"), shelves: find("bookshelves", "bookshelf"),
        };
        if (columns.id < 0 || columns.title < 0 || columns.authors < 0) {
          throw new Error("Official catalogue columns did not match the expected schema.");
        }
        return;
      }
      const id = Number(values[columns.id]);
      const title = (values[columns.title] ?? "").replace(/\s+/g, " ").trim();
      if (!Number.isSafeInteger(id) || id < 1 || !title) return;
      if (columns.type >= 0 && (values[columns.type] ?? "").trim().toLowerCase() !== "text") return;
      batch.push({
        id, title, authors: splitList(values[columns.authors]),
        subjects: splitList(columns.subjects >= 0 ? values[columns.subjects] : ""),
        bookshelves: splitList(columns.shelves >= 0 ? values[columns.shelves] : ""),
        languages: splitList(columns.language >= 0 ? values[columns.language] : ""),
        download_count: 0,
      });
      if (batch.length >= 800) await flush();
    };
    const consume = async (chunk: string) => {
      for (let i = 0; i < chunk.length; i++) {
        const ch = chunk[i];
        if (quoted && pendingQuote) {
          if (ch === '"') { field += '"'; pendingQuote = false; continue; }
          quoted = false; pendingQuote = false;
        }
        if (quoted) {
          if (ch === '"') pendingQuote = true;
          else field += ch;
        } else if (ch === '"' && field.length === 0) quoted = true;
        else if (ch === ",") { row.push(field); field = ""; }
        else if (ch === "\n") {
          row.push(field.replace(/\r$/, "")); field = "";
          if (row.some((value) => value.trim())) await acceptRow(row);
          row = [];
        } else field += ch;
      }
    };
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      await consume(decoder.decode(value, { stream: true }));
    }
    await consume(decoder.decode());
    if (pendingQuote) { quoted = false; pendingQuote = false; }
    if (field.length || row.length) { row.push(field.replace(/\r$/, "")); await acceptRow(row); }
    await flush();
    if (processed < 10_000) throw new Error(`Catalogue sanity check failed: only ${processed} text records were processed.`);
    const { error: finishError } = await db.from("gutenberg_catalog_state").update({
      status: "ready", completed_at: new Date().toISOString(), book_count: processed, error_message: null,
    }).eq("singleton", true);
    if (finishError) throw new Error(finishError.message);
    return Response.json({ ok: true, processed, source: "Project Gutenberg weekly CSV" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown catalogue sync error.";
    await db.from("gutenberg_catalog_state").update({
      status: "error", error_message: message.slice(0, 500),
    }).eq("singleton", true);
    return Response.json({ error: message, processed_before_error: processed }, { status: 502 });
  }
});
