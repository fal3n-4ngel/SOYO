import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export function getSoyoDataDir(): string {
  const dir = process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

let dbInstance: DatabaseSync | null = null;

export function getSoyoDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = path.join(getSoyoDataDir(), "soyo.db");
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS addons (
      id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      config_json TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS addon_sources (
      addon_id TEXT NOT NULL,
      source_key TEXT NOT NULL,
      search_enabled INTEGER NOT NULL DEFAULT 1,
      feed_enabled INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (addon_id, source_key)
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      is_hidden INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS library_items (
      id TEXT PRIMARY KEY,
      addon_id TEXT NOT NULL,
      source_key TEXT NOT NULL,
      external_id TEXT NOT NULL,
      title TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'video',
      cover_url TEXT NOT NULL DEFAULT '',
      author TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      category_id TEXT NOT NULL DEFAULT 'default',
      is_nsfw INTEGER NOT NULL DEFAULT 0,
      is_hidden INTEGER NOT NULL DEFAULT 0,
      merged_group_id TEXT,
      last_chapter TEXT,
      last_page INTEGER NOT NULL DEFAULT 0,
      last_position REAL NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(addon_id, source_key, external_id)
    );

    CREATE TABLE IF NOT EXISTS saved_searches (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      query TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'all',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Seed default addons (Local, Torrent, Yume, Aniyomi)
  const now = Date.now();
  const insertAddon = db.prepare(
    "INSERT OR IGNORE INTO addons (id, enabled, config_json, updated_at) VALUES (?, ?, '{}', ?)"
  );
  insertAddon.run("local", 1, now);
  insertAddon.run("torrent", 1, now);
  insertAddon.run("yume", 1, now);
  insertAddon.run("aniyomi", 1, now);

  // Seed default categories
  const catCount = db
    .prepare("SELECT COUNT(*) as cnt FROM categories")
    .get() as { cnt: number };
  if (catCount.cnt === 0) {
    const insertCat = db.prepare(
      "INSERT INTO categories (id, name, is_hidden, sort_order) VALUES (?, ?, ?, ?)"
    );
    insertCat.run("default", "All Library", 0, 0);
    insertCat.run("favorites", "Favorites", 0, 1);
    insertCat.run("watchlist", "Watchlist", 0, 2);
    insertCat.run("reading", "Reading", 0, 3);
    insertCat.run("vault", "Private Vault", 1, 99);
  }

  // Seed default settings
  const insertSetting = db.prepare(
    "INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)"
  );
  const defaults: Record<string, string> = {
    blur_covers: "false",
    incognito: "false",
    vault_pin: "",
    reader_mode: "webtoon",
  };
  for (const [k, v] of Object.entries(defaults)) {
    insertSetting.run(k, v);
  }

  dbInstance = db;
  return db;
}

export function getSoyoSettings(): Record<string, string> {
  const db = getSoyoDb();
  const rows = db
    .prepare("SELECT key, value FROM app_settings")
    .all() as Array<{ key: string; value: string }>;
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function setSoyoSetting(key: string, value: string): void {
  const db = getSoyoDb();
  db.prepare(
    "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(key, value);
}

export function isAddonEnabled(addonId: string): boolean {
  const db = getSoyoDb();
  const row = db
    .prepare("SELECT enabled FROM addons WHERE id = ?")
    .get(addonId) as { enabled: number } | undefined;
  return row ? row.enabled === 1 : false;
}

export function setAddonEnabled(addonId: string, enabled: boolean): void {
  const db = getSoyoDb();
  db.prepare(
    `INSERT INTO addons (id, enabled, config_json, updated_at)
     VALUES (?, ?, '{}', ?)
     ON CONFLICT(id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at`
  ).run(addonId, enabled ? 1 : 0, Date.now());
}
