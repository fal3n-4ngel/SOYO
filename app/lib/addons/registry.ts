import { isAddonEnabled } from "@/app/lib/soyo-db";
import {
  getAniyomiCatalog,
  getAniyomiMeta,
  getAniyomiStreams,
} from "./aniyomi-addon";
import {
  getLocalCatalog,
  getLocalMeta,
  getLocalStreams,
} from "./local-addon";
import {
  getTorrentMeta,
  getTorrentStreams,
  searchTorrentAddon,
} from "./torrent-addon";
import {
  getYumeCatalog,
  getYumeMeta,
  getYumeStreams,
} from "./yume-addon";
import type {
  AddonManifest,
  CatalogItem,
  CatalogRow,
  MetaDetail,
  StreamOption,
  StremioMediaType,
} from "./types";

export function listAddons(): AddonManifest[] {
  return [
    {
      id: "local",
      name: "Local PC & Drives",
      version: "1.0.0",
      description:
        "Streams local movies, anime, CBZ comics, and ASMR audio directly from your configured PC/NAS drives.",
      mediaTypes: ["video", "comic", "voice"],
      enabled: isAddonEnabled("local"),
    },
    {
      id: "torrent",
      name: "Torrent (WebTorrent)",
      version: "1.0.0",
      description:
        "Search and stream magnet/torrent movies directly in the browser without downloading first.",
      mediaTypes: ["video"],
      enabled: isAddonEnabled("torrent"),
    },
    {
      id: "yume",
      name: "Yume (18+ Sources)",
      version: "1.0.0",
      description:
        "92 pluggable sources for doujinshi, anime OVA, ASMR, and novels. All sources enabled for search; hidden when disabled.",
      mediaTypes: ["comic", "video", "voice", "novel"],
      nsfw: true,
      configurable: true,
      enabled: isAddonEnabled("yume"),
    },
    {
      id: "aniyomi",
      name: "Aniyomi (Anime)",
      version: "1.0.0",
      description:
        "Trending anime catalog via AniList with episode stream resolution from Local Drive + Nyaa WebTorrent.",
      mediaTypes: ["anime"],
      enabled: isAddonEnabled("aniyomi"),
    },
  ];
}

export async function getBoardCatalogRows(): Promise<CatalogRow[]> {
  const rows: CatalogRow[] = [];

  if (isAddonEnabled("local")) {
    const localItems = await getLocalCatalog("", "all");
    if (localItems.length > 0) {
      rows.push({
        id: "local-files",
        title: "On Your PC",
        addonId: "local",
        items: localItems.slice(0, 18),
      });
    }
  }

  if (isAddonEnabled("yume")) {
    const yumeItems = await getYumeCatalog("", "all", "all", 1);
    if (yumeItems.length > 0) {
      rows.push({
        id: "yume-feed",
        title: "Yume · Latest",
        addonId: "yume",
        items: yumeItems.slice(0, 18),
      });
    }
  }

  if (isAddonEnabled("aniyomi")) {
    const animeItems = await getAniyomiCatalog("", 1);
    if (animeItems.length > 0) {
      rows.push({
        id: "aniyomi-feed",
        title: "Trending Anime",
        addonId: "aniyomi",
        items: animeItems.slice(0, 12),
      });
    }
  }

  return rows;
}

export async function discoverCatalog(opts: {
  query?: string;
  addonId?: string;
  mediaType?: StremioMediaType | "all";
  sourceKey?: string;
  page?: number;
}): Promise<CatalogItem[]> {
  const q = (opts.query || "").trim();
  const addonFilter = opts.addonId || "all";
  const mediaType = opts.mediaType || "all";
  const sourceKey = opts.sourceKey || "all";
  const page = opts.page || 1;

  const tasks: Promise<CatalogItem[]>[] = [];

  if ((addonFilter === "all" || addonFilter === "local") && isAddonEnabled("local")) {
    tasks.push(getLocalCatalog(q, mediaType));
  }

  if (
    q &&
    (addonFilter === "all" || addonFilter === "torrent") &&
    isAddonEnabled("torrent") &&
    (mediaType === "all" || mediaType === "video")
  ) {
    tasks.push(searchTorrentAddon(q));
  }

  if ((addonFilter === "all" || addonFilter === "yume") && isAddonEnabled("yume")) {
    tasks.push(getYumeCatalog(q, mediaType, sourceKey, page));
  }

  if (
    (addonFilter === "all" || addonFilter === "aniyomi") &&
    isAddonEnabled("aniyomi") &&
    (mediaType === "all" || mediaType === "anime")
  ) {
    tasks.push(getAniyomiCatalog(q, page));
  }

  const settled = await Promise.allSettled(tasks);
  const items: CatalogItem[] = [];
  for (const r of settled) {
    if (r.status === "fulfilled") items.push(...r.value);
  }
  return items;
}

export async function resolveMeta(
  addonId: string,
  id: string
): Promise<MetaDetail> {
  switch (addonId) {
    case "local":
      return getLocalMeta(id);
    case "torrent":
      return getTorrentMeta(id);
    case "yume":
      return getYumeMeta(id);
    case "aniyomi":
      return getAniyomiMeta(id);
    default:
      throw new Error(`Unknown addon: ${addonId}`);
  }
}

export async function resolveStreams(
  addonId: string,
  id: string,
  episodeId: string
): Promise<StreamOption[]> {
  switch (addonId) {
    case "local":
      return getLocalStreams(id, episodeId);
    case "torrent":
      return getTorrentStreams(id);
    case "yume":
      return getYumeStreams(id, episodeId);
    case "aniyomi":
      return getAniyomiStreams(id, episodeId);
    default:
      return [];
  }
}
