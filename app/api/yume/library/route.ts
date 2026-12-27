import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb, getSettingsMap } from "@/app/lib/yume/db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const includeHidden = searchParams.get("includeHidden") === "1";
  const pin = searchParams.get("pin") || "";

  const db = getDb();
  const settings = getSettingsMap();
  const vaultPin = settings.vault_pin || "";

  const vaultUnlocked =
    includeHidden && (!vaultPin || vaultPin === pin);

  const categories = db
    .prepare("SELECT * FROM categories ORDER BY sort_order ASC")
    .all() as Array<{
    id: string;
    name: string;
    is_hidden: number;
    sort_order: number;
  }>;

  const items = vaultUnlocked
    ? db
        .prepare("SELECT * FROM library_items ORDER BY updated_at DESC")
        .all()
    : db
        .prepare(
          "SELECT * FROM library_items WHERE is_hidden = 0 ORDER BY updated_at DESC"
        )
        .all();

  return NextResponse.json({
    categories: vaultUnlocked
      ? categories
      : categories.filter((c) => c.is_hidden === 0),
    items,
    vaultProtected: Boolean(vaultPin),
    vaultUnlocked,
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    action?: "upsert" | "delete" | "progress" | "merge" | "createCategory";
    sourceKey?: string;
    externalId?: string;
    title?: string;
    mediaType?: string;
    coverUrl?: string;
    author?: string;
    description?: string;
    tags?: string[];
    categoryId?: string;
    isHidden?: boolean;
    chapterId?: string;
    page?: number;
    position?: number;
    itemIds?: string[];
    mergedTitle?: string;
    categoryName?: string;
    categoryHidden?: boolean;
  };

  const db = getDb();
  const now = Date.now();

  if (body.action === "createCategory" && body.categoryName?.trim()) {
    const id = crypto.randomUUID();
    db.prepare(
      "INSERT INTO categories (id, name, is_hidden, sort_order) VALUES (?, ?, ?, ?)"
    ).run(id, body.categoryName.trim(), body.categoryHidden ? 1 : 0, 50);
    return NextResponse.json({ ok: true, id });
  }

  if (body.action === "merge" && Array.isArray(body.itemIds) && body.itemIds.length >= 2) {
    const groupId = crypto.randomUUID();
    const stmt = db.prepare(
      "UPDATE library_items SET merged_group_id = ?, updated_at = ? WHERE id = ?"
    );
    for (const id of body.itemIds) {
      stmt.run(groupId, now, id);
    }
    return NextResponse.json({ ok: true, mergedGroupId: groupId });
  }

  if (!body.sourceKey || !body.externalId) {
    return NextResponse.json(
      { error: "Missing sourceKey or externalId" },
      { status: 400 }
    );
  }

  if (body.action === "delete") {
    db.prepare(
      "DELETE FROM library_items WHERE source_key = ? AND external_id = ?"
    ).run(body.sourceKey, body.externalId);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "progress") {
    db.prepare(
      `UPDATE library_items
       SET last_read_chapter = COALESCE(?, last_read_chapter),
           last_read_page = COALESCE(?, last_read_page),
           last_read_position = COALESCE(?, last_read_position),
           updated_at = ?
       WHERE source_key = ? AND external_id = ?`
    ).run(
      body.chapterId ?? null,
      typeof body.page === "number" ? body.page : null,
      typeof body.position === "number" ? body.position : null,
      now,
      body.sourceKey,
      body.externalId
    );
    return NextResponse.json({ ok: true });
  }

  const catId = body.categoryId || "default";
  const cat = db
    .prepare("SELECT is_hidden FROM categories WHERE id = ?")
    .get(catId) as { is_hidden: number } | undefined;
  const isHidden =
    typeof body.isHidden === "boolean"
      ? body.isHidden
        ? 1
        : 0
      : cat?.is_hidden ?? 0;

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO library_items (
      id, source_key, external_id, title, media_type, cover_url, author, description,
      tags_json, category_id, is_hidden, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(source_key, external_id) DO UPDATE SET
      title = excluded.title,
      cover_url = excluded.cover_url,
      category_id = excluded.category_id,
      is_hidden = excluded.is_hidden,
      updated_at = excluded.updated_at`
  ).run(
    id,
    body.sourceKey,
    body.externalId,
    body.title || "Untitled",
    body.mediaType || "comic",
    body.coverUrl || "",
    body.author || "",
    body.description || "",
    JSON.stringify(body.tags || []),
    catId,
    isHidden,
    now,
    now
  );

  return NextResponse.json({ ok: true });
}
