import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export function getDataDir(): string {
  const dir = process.env.DATA_DIR || path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getLocalMediaDir(): string {
  const envDir = process.env.LOCAL_MEDIA_DIR;
  if (envDir) {
    if (!fs.existsSync(envDir)) fs.mkdirSync(envDir, { recursive: true });
    return envDir;
  }
  const defaultDir = path.join(getDataDir(), "local-media");
  if (!fs.existsSync(defaultDir)) {
    fs.mkdirSync(defaultDir, { recursive: true });
  }
  try {
    const db = getDb();
    const row = db
      .prepare("SELECT value FROM app_settings WHERE key = 'local_media_dir'")
      .get() as { value: string } | undefined;
    if (row?.value && fs.existsSync(row.value)) {
      return row.value;
    }
  } catch {
    // ignore before db init
  }
  return defaultDir;
}

export function getPluginsDir(): string {
  const dir = process.env.PLUGINS_DIR || path.join(process.cwd(), "plugins");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = path.join(getDataDir(), "yume.db");
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      is_hidden INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS library_items (
      id TEXT PRIMARY KEY,
      source_key TEXT NOT NULL,
      external_id TEXT NOT NULL,
      title TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'comic',
      cover_url TEXT NOT NULL DEFAULT '',
      author TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      category_id TEXT NOT NULL DEFAULT 'default',
      is_hidden INTEGER NOT NULL DEFAULT 0,
      merged_group_id TEXT,
      last_read_chapter TEXT,
      last_read_page INTEGER NOT NULL DEFAULT 0,
      last_read_position REAL NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(source_key, external_id)
    );

    CREATE TABLE IF NOT EXISTS saved_searches (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      query TEXT NOT NULL,
      source_key TEXT NOT NULL DEFAULT 'all',
      media_type TEXT NOT NULL DEFAULT 'all',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sources_state (
      source_key TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      settings_json TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const existingCats = db
    .prepare("SELECT COUNT(*) as cnt FROM categories")
    .get() as { cnt: number };
  if (existingCats.cnt === 0) {
    const insertCat = db.prepare(
      "INSERT INTO categories (id, name, is_hidden, sort_order) VALUES (?, ?, ?, ?)"
    );
    insertCat.run("default", "All Library", 0, 0);
    insertCat.run("favorites", "Favorites", 0, 1);
    insertCat.run("reading", "Reading", 0, 2);
    insertCat.run("watch", "Watch & ASMR", 0, 3);
    insertCat.run("vault", "Hidden Vault", 1, 99);
  }

  const defaultSettings: Record<string, string> = {
    blur_covers: "false",
    incognito: "false",
    vault_pin: "",
    reader_mode: "webtoon",
    local_media_dir: getLocalMediaDir(),
  };

  const insertSetting = db.prepare(
    "INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)"
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  dbInstance = db;
  return db;
}

export function getSettingsMap(): Record<string, string> {
  const db = getDb();
  const rows = db
    .prepare("SELECT key, value FROM app_settings")
    .all() as Array<{ key: string; value: string }>;
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function setSetting(key: string, value: string): void {
  const db = getDb();
  db.prepare(
    "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(key, value);
}
