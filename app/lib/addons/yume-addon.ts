import { getSoyoDb } from "@/app/lib/soyo-db";
import { getParkPlugins } from "@/app/lib/yume/plugins/park-runtime-host";
import type { SourcePlugin } from "@/app/lib/yume/plugins/types";
import type {
  CatalogItem,
  MetaDetail,
  StreamOption,
  StremioMediaType,
} from "./types";

const DEFAULT_FEED_SOURCES = new Set(["nhentai", "hentaiasmr"]);

export function getYumeSourceList(): Array<{
  key: string;
  name: string;
  mediaType: StremioMediaType;
  searchEnabled: boolean;
  feedEnabled: boolean;
}> {
  const db = getSoyoDb();
  const rows = db
    .prepare(
      "SELECT source_key, search_enabled, feed_enabled FROM addon_sources WHERE addon_id = 'yume'"
    )
    .all() as Array<{
    source_key: string;
    search_enabled: number;
    feed_enabled: number;
  }>;
  const map = new Map(rows.map((r) => [r.source_key, r]));

  return getParkPlugins().map((p) => {
    const st = map.get(p.manifest.key);
    return {
      key: p.manifest.key,
      name: p.manifest.name,
      mediaType: p.manifest.mediaTypes[0] || "comic",
      // All Yume plugins are ON by default for search
      searchEnabled: st ? st.search_enabled === 1 : true,
      feedEnabled: st
        ? st.feed_enabled === 1
        : DEFAULT_FEED_SOURCES.has(p.manifest.key),
    };
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), ms)
    ),
  ]);
}

async function mapConcurrent<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let idx = 0;

  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      try {
        results[i] = { status: "fulfilled", value: await fn(items[i]) };
      } catch (reason) {
        results[i] = { status: "rejected", reason };
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker())
  );
  return results;
}

function toCatalogItem(
  it: {
    id: string;
    sourceKey: string;
    title: string;
    cover: string;
    mediaType: StremioMediaType;
    author?: string;
    badge?: string;
  },
  sourceName: string
): CatalogItem {
  return {
    id: `${it.sourceKey}:${it.id}`,
    addonId: "yume",
    sourceKey: it.sourceKey,
    sourceName,
    title: it.title,
    cover: it.cover,
    mediaType: it.mediaType,
    author: it.author,
    badge: it.badge || sourceName,
    nsfw: true,
  };
}

export async function getYumeCatalog(
  query = "",
  mediaType: StremioMediaType | "all" = "all",
  sourceFilter = "all",
  page = 1
): Promise<CatalogItem[]> {
  const states = new Map(getYumeSourceList().map((s) => [s.key, s]));
  const plugins = getParkPlugins().filter((p) => {
    const st = states.get(p.manifest.key);
    if (sourceFilter !== "all" && p.manifest.key !== sourceFilter) return false;
    if (
      mediaType !== "all" &&
      !p.manifest.mediaTypes.includes(mediaType as never)
    ) {
      return false;
    }
    // Search uses ALL enabled Yume plugins (default ON); Feed uses pinned/fast sources
    return query.trim() ? st?.searchEnabled ?? true : st?.feedEnabled ?? false;
  });

  const concurrency = query.trim() ? 8 : 4;
  const timeoutMs = query.trim() ? 5500 : 8000;

  const settled = await mapConcurrent<SourcePlugin, CatalogItem[]>(
    plugins,
    concurrency,
    async (p) => {
      const res = await withTimeout(
        query.trim()
          ? p.search(query.trim(), page, mediaType === "anime" ? "video" : (mediaType as never))
          : p.feed(page),
        timeoutMs
      );
      return (res.items || []).slice(0, query.trim() ? 8 : 20).map((it) =>
        toCatalogItem(
          {
            id: it.id,
            sourceKey: p.manifest.key,
            title: it.title,
            cover: it.cover,
            mediaType: it.mediaType,
            author: it.author,
            badge: it.badge,
          },
          p.manifest.name
        )
      );
    }
  );

  const out: CatalogItem[] = [];
  for (const r of settled) {
    if (r.status === "fulfilled") out.push(...r.value);
  }
  return out;
}

function splitYumeId(compositeId: string): { sourceKey: string; rawId: string } {
  const idx = compositeId.indexOf(":");
  if (idx === -1) return { sourceKey: "nhentai", rawId: compositeId };
  return {
    sourceKey: compositeId.slice(0, idx),
    rawId: compositeId.slice(idx + 1),
  };
}

export async function getYumeMeta(compositeId: string): Promise<MetaDetail> {
  const { sourceKey, rawId } = splitYumeId(compositeId);
  const plugin = getParkPlugins().find((p) => p.manifest.key === sourceKey);
  if (!plugin) throw new Error("Yume source not found");

  const d = await plugin.detail(rawId);
  return {
    id: compositeId,
    addonId: "yume",
    sourceKey,
    sourceName: plugin.manifest.name,
    title: d.title,
    cover: d.cover,
    mediaType: d.mediaType,
    author: d.author,
    description: d.description || "",
    status: d.status,
    tags: d.tags || [],
    nsfw: true,
    episodes: d.chapters.map((c, idx) => ({
      id: c.id,
      title: c.title,
      number: idx + 1,
      date: c.date,
    })),
    suggestions: (d.suggestions || []).map((s) =>
      toCatalogItem(
        {
          id: s.id,
          sourceKey: s.sourceKey,
          title: s.title,
          cover: s.cover,
          mediaType: s.mediaType,
        },
        plugin.manifest.name
      )
    ),
  };
}

export async function getYumeStreams(
  compositeId: string,
  episodeId: string
): Promise<StreamOption[]> {
  const { sourceKey, rawId } = splitYumeId(compositeId);
  const plugin = getParkPlugins().find((p) => p.manifest.key === sourceKey);
  if (!plugin) throw new Error("Yume source not found");

  if (plugin.manifest.mediaTypes.includes("comic") && plugin.chapter) {
    const ch = await plugin.chapter(rawId, episodeId);
    return [
      {
        label: `${plugin.manifest.name} · Reader`,
        sourceName: plugin.manifest.name,
        url: "",
        kind: "comic",
        pages: ch.pages,
      },
    ];
  }

  if (plugin.media) {
    const m = await plugin.media(rawId, episodeId);
    return m.streams.map((s) => ({
      label: s.label,
      sourceName: plugin.manifest.name,
      url: s.url,
      kind: s.format === "audio" ? "audio" : s.format === "hls" ? "hls" : "video",
    }));
  }

  return [];
}
