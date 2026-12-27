import { getLibrary, getMovieMeta } from "@/app/lib/serverUtils";
import { parseMediaInfo } from "@/app/lib/mediaParser";
import { localSourcePlugin } from "@/app/lib/yume/plugins/local-source";
import type {
  CatalogItem,
  MetaDetail,
  StreamOption,
  StremioMediaType,
} from "./types";

export async function getLocalCatalog(
  query = "",
  mediaType: StremioMediaType | "all" = "all"
): Promise<CatalogItem[]> {
  const q = query.trim().toLowerCase();
  const items: CatalogItem[] = [];

  // 1. SOYO's video library (movies / anime)
  if (mediaType === "all" || mediaType === "video" || mediaType === "anime") {
    try {
      const movies = await getLibrary(false);
      for (const m of movies) {
        const parsed = parseMediaInfo(m.name);
        if (
          q &&
          !m.name.toLowerCase().includes(q) &&
          !parsed.cleanTitle.toLowerCase().includes(q) &&
          !m.folder.toLowerCase().includes(q)
        ) {
          continue;
        }
        items.push({
          id: `soyo:${encodeURIComponent(m.name)}`,
          addonId: "local",
          sourceKey: "local-video",
          sourceName: "Local Drive",
          title: parsed.cleanTitle || m.name,
          cover: `/api/thumbnail/${encodeURIComponent(m.name)}`,
          mediaType: "video",
          badge: parsed.resolution || m.format.replace(".", "").toUpperCase(),
          nsfw: false,
          streamUrl: `/stream/${encodeURIComponent(m.name)}`,
        });
      }
    } catch {
      // ignore if mediaDirs empty
    }
  }

  // 2. Yume's local CBZ / image folders / ASMR audio
  if (mediaType === "all" || mediaType === "comic" || mediaType === "voice") {
    try {
      const res = q
        ? await localSourcePlugin.search(q, 1, mediaType === "voice" ? "voice" : mediaType === "comic" ? "comic" : "all")
        : await localSourcePlugin.feed(1);

      for (const it of res.items) {
        if (it.mediaType === "video") continue; // already covered by SOYO's scanner
        items.push({
          id: `vault:${it.id}`,
          addonId: "local",
          sourceKey: "local-vault",
          sourceName: "Local Vault",
          title: it.title,
          cover: it.cover,
          mediaType: it.mediaType,
          badge: it.badge,
          nsfw: false,
        });
      }
    } catch {
      // ignore
    }
  }

  return items;
}

export async function getLocalMeta(id: string): Promise<MetaDetail> {
  if (id.startsWith("soyo:")) {
    const movieName = decodeURIComponent(id.slice(5));
    const found = getMovieMeta(movieName);
    const parsed = parseMediaInfo(movieName);

    return {
      id,
      addonId: "local",
      sourceKey: "local-video",
      sourceName: "Local Drive",
      title: parsed.cleanTitle || movieName,
      cover: `/api/thumbnail/${encodeURIComponent(movieName)}`,
      mediaType: "video",
      description: found
        ? `Local file in ${found.folder || "root"} (${found.format})`
        : `Local video ${movieName}`,
      tags: [parsed.resolution, found?.folder].filter(Boolean) as string[],
      episodes: [{ id: movieName, title: "Play Direct Stream", number: 1 }],
      suggestions: [],
      streamUrl: `/stream/${encodeURIComponent(movieName)}`,
    };
  }

  const rawId = id.startsWith("vault:") ? id.slice(6) : id;
  const d = await localSourcePlugin.detail(rawId);
  return {
    id,
    addonId: "local",
    sourceKey: "local-vault",
    sourceName: "Local Vault",
    title: d.title,
    cover: d.cover,
    mediaType: d.mediaType,
    description: d.description,
    tags: d.tags || [],
    episodes: d.chapters.map((c, idx) => ({
      id: c.id,
      title: c.title,
      number: idx + 1,
    })),
    suggestions: [],
  };
}

export async function getLocalStreams(
  id: string,
  episodeId: string
): Promise<StreamOption[]> {
  if (id.startsWith("soyo:")) {
    const movieName = decodeURIComponent(id.slice(5));
    return [
      {
        label: "SOYO Direct Stream",
        sourceName: "Local Drive",
        url: `/api/stream/${encodeURIComponent(movieName)}`,
        kind: "video",
      },
    ];
  }

  const rawId = id.startsWith("vault:") ? id.slice(6) : id;
  const detail = await localSourcePlugin.detail(rawId);
  if (detail.mediaType === "comic" && localSourcePlugin.chapter) {
    const ch = await localSourcePlugin.chapter(rawId, episodeId);
    return [
      {
        label: "Local Comic Reader",
        sourceName: "Local Vault",
        url: "",
        kind: "comic",
        pages: ch.pages,
      },
    ];
  }

  if (localSourcePlugin.media) {
    const m = await localSourcePlugin.media(rawId, episodeId);
    return m.streams.map((s) => ({
      label: s.label,
      sourceName: "Local Vault",
      url: s.url,
      kind: s.format === "audio" ? "audio" : s.format === "hls" ? "hls" : "video",
    }));
  }

  return [];
}
