import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb, getSettingsMap, setSetting } from "@/app/lib/yume/db";

const ALLOWED_KEYS = new Set([
  "blur_covers",
  "incognito",
  "vault_pin",
  "reader_mode",
  "local_media_dir",
]);

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const db = getDb();
  const settings = getSettingsMap();

  if (searchParams.get("export") === "1") {
    const library = db.prepare("SELECT * FROM library_items").all();
    const categories = db.prepare("SELECT * FROM categories").all();
    const savedSearches = db.prepare("SELECT * FROM saved_searches").all();
    return NextResponse.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      library,
      categories,
      savedSearches,
    });
  }

  const savedSearches = db
    .prepare("SELECT * FROM saved_searches ORDER BY created_at DESC")
    .all();

  return NextResponse.json({
    settings: {
      blur_covers: settings.blur_covers === "true",
      incognito: settings.incognito === "true",
      has_vault_pin: Boolean(settings.vault_pin),
      reader_mode: settings.reader_mode || "webtoon",
      local_media_dir: settings.local_media_dir || "",
    },
    savedSearches,
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    action?: "updateSettings" | "saveSearch" | "deleteSearch" | "importBackup";
    settings?: Record<string, string | boolean>;
    search?: { label: string; query: string; sourceKey?: string; mediaType?: string };
    searchId?: string;
    backup?: {
      library?: Array<Record<string, unknown>>;
    };
  };

  const db = getDb();

  if (body.action === "saveSearch" && body.search?.query?.trim()) {
    const id = crypto.randomUUID();
    db.prepare(
      "INSERT INTO saved_searches (id, label, query, source_key, media_type, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(
      id,
      body.search.label?.trim() || body.search.query.trim(),
      body.search.query.trim(),
      body.search.sourceKey || "all",
      body.search.mediaType || "all",
      Date.now()
    );
    return NextResponse.json({ ok: true, id });
  }

  if (body.action === "deleteSearch" && body.searchId) {
    db.prepare("DELETE FROM saved_searches WHERE id = ?").run(body.searchId);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "importBackup" && Array.isArray(body.backup?.library)) {
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO library_items (
        id, source_key, external_id, title, media_type, cover_url, author, description,
        tags_json, category_id, is_hidden, merged_group_id, last_read_chapter,
        last_read_page, last_read_position, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of body.backup.library) {
      stmt.run(
        String(item.id || crypto.randomUUID()),
        String(item.source_key || "showcase"),
        String(item.external_id || ""),
        String(item.title || "Untitled"),
        String(item.media_type || "comic"),
        String(item.cover_url || ""),
        String(item.author || ""),
        String(item.description || ""),
        String(item.tags_json || "[]"),
        String(item.category_id || "default"),
        Number(item.is_hidden || 0),
        item.merged_group_id ? String(item.merged_group_id) : null,
        item.last_read_chapter ? String(item.last_read_chapter) : null,
        Number(item.last_read_page || 0),
        Number(item.last_read_position || 0),
        Number(item.created_at || Date.now()),
        Number(item.updated_at || Date.now())
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (body.settings) {
    for (const [k, v] of Object.entries(body.settings)) {
      if (ALLOWED_KEYS.has(k)) {
        setSetting(k, String(v));
      }
    }
  }

  return NextResponse.json({ ok: true });
}
