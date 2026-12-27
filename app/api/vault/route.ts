import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getSoyoDb,
  getSoyoSettings,
  isAddonEnabled,
  setSoyoSetting,
} from "@/app/lib/soyo-db";

const ALLOWED_SETTINGS = new Set([
  "blur_covers",
  "incognito",
  "vault_pin",
  "reader_mode",
]);

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const includeHidden = searchParams.get("includeHidden") === "1";
  const pin = searchParams.get("pin") || "";

  const db = getSoyoDb();
  const settings = getSoyoSettings();
  const vaultPin = settings.vault_pin || "";
  const vaultUnlocked = includeHidden && (!vaultPin || vaultPin === pin);
  const yumeEnabled = isAddonEnabled("yume");

  if (searchParams.get("export") === "1") {
    const library = db.prepare("SELECT * FROM library_items").all();
    const categories = db.prepare("SELECT * FROM categories").all();
    const savedSearches = db.prepare("SELECT * FROM saved_searches").all();
    return NextResponse.json({
      version: 2,
      exportedAt: new Date().toISOString(),
      library,
      categories,
      savedSearches,
    });
  }

  const categories = db
    .prepare("SELECT * FROM categories ORDER BY sort_order ASC")
    .all() as Array<{
    id: string;
    name: string;
    is_hidden: number;
    sort_order: number;
  }>;

  const allItems = db
    .prepare("SELECT * FROM library_items ORDER BY updated_at DESC")
    .all() as Array<{
    id: string;
    addon_id: string;
    source_key: string;
    external_id: string;
    title: string;
    media_type: string;
    cover_url: string;
    category_id: string;
    is_nsfw: number;
    is_hidden: number;
    merged_group_id: string | null;
    last_chapter: string | null;
    last_page: number;
    last_position: number;
    updated_at: number;
  }>;

  const visibleItems = allItems.filter((item) => {
    if (!yumeEnabled && item.addon_id === "yume") return false;
    if (!vaultUnlocked && item.is_hidden === 1) return false;
    return true;
  });

  const savedSearches = db
    .prepare("SELECT * FROM saved_searches ORDER BY created_at DESC")
    .all();

  return NextResponse.json({
    categories: vaultUnlocked
      ? categories
      : categories.filter((c) => c.is_hidden === 0),
    items: visibleItems,
    savedSearches,
    vaultProtected: Boolean(vaultPin),
    vaultUnlocked,
    settings: {
      blur_covers: settings.blur_covers === "true",
      incognito: settings.incognito === "true",
      has_vault_pin: Boolean(vaultPin),
      reader_mode: settings.reader_mode || "webtoon",
    },
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    action?:
      | "upsert"
      | "delete"
      | "progress"
      | "merge"
      | "saveSearch"
      | "deleteSearch"
      | "updateSettings";
    addonId?: string;
    sourceKey?: string;
    externalId?: string;
    title?: string;
    mediaType?: string;
    coverUrl?: string;
    author?: string;
    description?: string;
    tags?: string[];
    categoryId?: string;
    isNsfw?: boolean;
    chapterId?: string;
    page?: number;
    position?: number;
    itemIds?: string[];
    search?: { label: string; query: string; mediaType?: string };
    searchId?: string;
    settings?: Record<string, string | boolean>;
  };

  const db = getSoyoDb();
  const now = Date.now();

  if (body.action === "updateSettings" && body.settings) {
    for (const [k, v] of Object.entries(body.settings)) {
      if (ALLOWED_SETTINGS.has(k)) setSoyoSetting(k, String(v));
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "saveSearch" && body.search?.query?.trim()) {
    const id = crypto.randomUUID();
    db.prepare(
      "INSERT INTO saved_searches (id, label, query, media_type, created_at) VALUES (?, ?, ?, ?, ?)"
    ).run(
      id,
      body.search.label?.trim() || body.search.query.trim(),
      body.search.query.trim(),
      body.search.mediaType || "all",
      now
    );
    return NextResponse.json({ ok: true, id });
  }

  if (body.action === "deleteSearch" && body.searchId) {
    db.prepare("DELETE FROM saved_searches WHERE id = ?").run(body.searchId);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "merge" && Array.isArray(body.itemIds) && body.itemIds.length >= 2) {
    const groupId = crypto.randomUUID();
    const stmt = db.prepare(
      "UPDATE library_items SET merged_group_id = ?, updated_at = ? WHERE id = ?"
    );
    for (const id of body.itemIds) stmt.run(groupId, now, id);
    return NextResponse.json({ ok: true, mergedGroupId: groupId });
  }

  if (!body.addonId || !body.sourceKey || !body.externalId) {
    return NextResponse.json({ error: "Missing identifiers" }, { status: 400 });
  }

  if (body.action === "delete") {
    db.prepare(
      "DELETE FROM library_items WHERE addon_id = ? AND source_key = ? AND external_id = ?"
    ).run(body.addonId, body.sourceKey, body.externalId);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "progress") {
    db.prepare(
      `UPDATE library_items
       SET last_chapter = COALESCE(?, last_chapter),
           last_page = COALESCE(?, last_page),
           last_position = COALESCE(?, last_position),
           updated_at = ?
       WHERE addon_id = ? AND source_key = ? AND external_id = ?`
    ).run(
      body.chapterId ?? null,
      typeof body.page === "number" ? body.page : null,
      typeof body.position === "number" ? body.position : null,
      now,
      body.addonId,
      body.sourceKey,
      body.externalId
    );
    return NextResponse.json({ ok: true });
  }

  const catId = body.categoryId || "default";
  const cat = db
    .prepare("SELECT is_hidden FROM categories WHERE id = ?")
    .get(catId) as { is_hidden: number } | undefined;
  const isHidden = cat?.is_hidden ?? 0;

  db.prepare(
    `INSERT INTO library_items (
      id, addon_id, source_key, external_id, title, media_type, cover_url, author,
      description, tags_json, category_id, is_nsfw, is_hidden, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(addon_id, source_key, external_id) DO UPDATE SET
      title = excluded.title,
      cover_url = excluded.cover_url,
      category_id = excluded.category_id,
      is_hidden = excluded.is_hidden,
      updated_at = excluded.updated_at`
  ).run(
    crypto.randomUUID(),
    body.addonId,
    body.sourceKey,
    body.externalId,
    body.title || "Untitled",
    body.mediaType || "video",
    body.coverUrl || "",
    body.author || "",
    body.description || "",
    JSON.stringify(body.tags || []),
    catId,
    body.isNsfw ? 1 : 0,
    isHidden,
    now,
    now
  );

  return NextResponse.json({ ok: true });
}
