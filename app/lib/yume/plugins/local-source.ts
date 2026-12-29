import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import { getLocalMediaDir } from "../db";
import type {
  ChapterPages,
  FeedResult,
  MediaStreamInfo,
  MediaType,
  SourceEntryDetail,
  SourceEntrySummary,
  SourcePlugin,
} from "./types";

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);
const VIDEO_EXTS = new Set([".mp4", ".webm", ".mkv", ".mov", ".avi"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".flac", ".ogg", ".m4a"]);
const ARCHIVE_EXTS = new Set([".cbz", ".zip"]);
const SKIP_DIRS = new Set([
  "$RECYCLE.BIN",
  "System Volume Information",
  "node_modules",
  ".git",
  ".next",
]);

function encodeId(relPath: string): string {
  return Buffer.from(relPath, "utf8").toString("base64url");
}

export function decodeLocalId(id: string): string | null {
  try {
    const rel = Buffer.from(id, "base64url").toString("utf8");
    const baseDir = path.resolve(getLocalMediaDir());
    const resolved = path.resolve(baseDir, rel);
    if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
      return null;
    }
    return resolved;
  } catch {
    return null;
  }
}

function scanDirRecursive(
  baseRoot: string,
  currentDir: string,
  depth: number,
  out: SourceEntrySummary[]
): void {
  if (depth > 4 || out.length >= 500) return;

  let dirents: fs.Dirent[];
  try {
    dirents = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  // Check if this folder itself is a comic chapter folder (contains images)
  if (currentDir !== baseRoot) {
    const images = dirents
      .filter((d) => !d.isDirectory() && IMAGE_EXTS.has(path.extname(d.name).toLowerCase()))
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (images.length > 0) {
      const rel = path.relative(baseRoot, currentDir);
      const id = encodeId(rel);
      out.push({
        id,
        sourceKey: "local",
        title: path.basename(currentDir),
        mediaType: "comic",
        cover: `/api/yume/local?id=${encodeURIComponent(id)}&entry=${encodeURIComponent(images[0])}`,
        badge: `${images.length}p`,
        nsfw: true,
        tags: ["local", "folder"],
      });
    }
  }

  for (const d of dirents) {
    if (out.length >= 500) break;
    if (d.name.startsWith(".") || d.name.startsWith("$") || SKIP_DIRS.has(d.name)) {
      continue;
    }

    const full = path.join(currentDir, d.name);
    if (d.isDirectory()) {
      scanDirRecursive(baseRoot, full, depth + 1, out);
      continue;
    }

    const ext = path.extname(d.name).toLowerCase();
    const rel = path.relative(baseRoot, full);
    const id = encodeId(rel);
    const title = path.basename(d.name, ext);

    if (ARCHIVE_EXTS.has(ext)) {
      out.push({
        id,
        sourceKey: "local",
        title,
        mediaType: "comic",
        cover: `/api/yume/local?id=${encodeURIComponent(id)}&cover=1`,
        badge: "CBZ",
        nsfw: true,
        tags: ["local", "cbz"],
      });
    } else if (VIDEO_EXTS.has(ext)) {
      out.push({
        id,
        sourceKey: "local",
        title,
        mediaType: "video",
        cover: `/api/yume/local?id=${encodeURIComponent(id)}&thumb=1`,
        badge: ext.slice(1).toUpperCase(),
        nsfw: true,
        tags: ["local", "video"],
      });
    } else if (AUDIO_EXTS.has(ext)) {
      out.push({
        id,
        sourceKey: "local",
        title,
        mediaType: "voice",
        cover: "",
        badge: "ASMR",
        nsfw: true,
        tags: ["local", "audio"],
      });
    }
  }
}

function scanEntries(): SourceEntrySummary[] {
  const root = getLocalMediaDir();
  if (!fs.existsSync(root)) return [];
  const entries: SourceEntrySummary[] = [];
  scanDirRecursive(root, root, 0, entries);
  return entries;
}

export const localSourcePlugin: SourcePlugin = {
  manifest: {
    key: "local",
    name: "Local PC & SOYO Drive",
    version: "1.1.0",
    mediaTypes: ["comic", "video", "voice"],
    nsfw: true,
    description:
      "Recursively streams MP4/MKV/WebM videos (with FFmpeg/AniList thumbnails), CBZ/ZIP archives, image folders, and MP3/FLAC audio from your configured PC drive or folder.",
    color: "#23201c",
    isLocal: true,
  },

  async feed(page: number): Promise<FeedResult> {
    if (page > 1) return { items: [], hasNext: false };
    return { items: scanEntries(), hasNext: false };
  },

  async search(
    query: string,
    page: number,
    mediaType: MediaType | "all" = "all"
  ): Promise<FeedResult> {
    if (page > 1) return { items: [], hasNext: false };
    const q = query.trim().toLowerCase();
    const items = scanEntries().filter((item) => {
      if (mediaType !== "all" && item.mediaType !== mediaType) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
    return { items, hasNext: false };
  },

  async detail(id: string): Promise<SourceEntryDetail> {
    const resolved = decodeLocalId(id);
    if (!resolved || !fs.existsSync(resolved)) {
      throw new Error("Local item not found");
    }

    const stat = fs.statSync(resolved);
    const name = path.basename(resolved);
    const ext = path.extname(name).toLowerCase();

    if (stat.isDirectory()) {
      const files = fs
        .readdirSync(resolved)
        .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      return {
        id,
        sourceKey: "local",
        title: name,
        mediaType: "comic",
        cover: files[0]
          ? `/api/yume/local?id=${encodeURIComponent(id)}&entry=${encodeURIComponent(files[0])}`
          : "",
        description: `Local image folder (${files.length} pages) at ${resolved}`,
        tags: ["local", "folder"],
        nsfw: true,
        chapters: [{ id: "folder", title: `Full Folder (${files.length} pages)`, number: 1 }],
      };
    }

    if (ARCHIVE_EXTS.has(ext)) {
      const zip = new AdmZip(resolved);
      const pages = zip
        .getEntries()
        .filter((e) => !e.isDirectory && IMAGE_EXTS.has(path.extname(e.entryName).toLowerCase()));
      return {
        id,
        sourceKey: "local",
        title: path.basename(name, ext),
        mediaType: "comic",
        cover: `/api/yume/local?id=${encodeURIComponent(id)}&cover=1`,
        description: `Local CBZ/ZIP archive (${pages.length} pages)`,
        tags: ["local", "cbz"],
        nsfw: true,
        chapters: [{ id: "cbz", title: `Chapter 1 (${pages.length} pages)`, number: 1 }],
      };
    }

    const mediaType: MediaType = VIDEO_EXTS.has(ext) ? "video" : "voice";
    return {
      id,
      sourceKey: "local",
      title: path.basename(name, ext),
      mediaType,
      cover: mediaType === "video" ? `/api/yume/local?id=${encodeURIComponent(id)}&thumb=1` : "",
      description: `Local ${mediaType} file (${name})`,
      tags: ["local", mediaType],
      nsfw: true,
      chapters: [{ id: "file", title: name, number: 1 }],
    };
  },

  async chapter(id: string): Promise<ChapterPages> {
    const resolved = decodeLocalId(id);
    if (!resolved || !fs.existsSync(resolved)) {
      throw new Error("Local item not found");
    }
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      const files = fs
        .readdirSync(resolved)
        .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      return {
        pages: files.map((f) => ({
          url: `/api/yume/local?id=${encodeURIComponent(id)}&entry=${encodeURIComponent(f)}`,
        })),
      };
    }

    const zip = new AdmZip(resolved);
    const entries = zip
      .getEntries()
      .filter((e) => !e.isDirectory && IMAGE_EXTS.has(path.extname(e.entryName).toLowerCase()))
      .sort((a, b) => a.entryName.localeCompare(b.entryName, undefined, { numeric: true }));

    return {
      pages: entries.map((e) => ({
        url: `/api/yume/local?id=${encodeURIComponent(id)}&entry=${encodeURIComponent(e.entryName)}`,
      })),
    };
  },

  async media(id: string): Promise<MediaStreamInfo> {
    const resolved = decodeLocalId(id);
    if (!resolved || !fs.existsSync(resolved)) {
      throw new Error("Local media not found");
    }
    const ext = path.extname(resolved).toLowerCase();
    const format = VIDEO_EXTS.has(ext) ? "mp4" : "audio";
    return {
      streams: [
        {
          label: "Direct Stream (SOYO)",
          url: `/api/yume/local?id=${encodeURIComponent(id)}&stream=1`,
          format,
        },
      ],
    };
  },
};
