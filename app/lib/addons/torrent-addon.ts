import type { CatalogItem, MetaDetail, StreamOption } from "./types";

const TRACKERS = [
  "udp://tracker.opentrackr.org:1337/announce",
  "udp://open.demonii.com:1337/announce",
  "udp://tracker.openbittorrent.com:80",
  "udp://tracker.coppersurfer.tk:6969",
]
  .map((t) => `tr=${encodeURIComponent(t)}`)
  .join("&");

export async function searchTorrentAddon(query: string): Promise<CatalogItem[]> {
  if (!query.trim()) return [];
  const items: CatalogItem[] = [];

  try {
    const ytsUrl = `https://yts.mx/api/v2/list_movies.json?query_term=${encodeURIComponent(
      query.trim()
    )}&sort_by=seeds&limit=10`;
    const res = await fetch(ytsUrl, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const movies = data?.data?.movies ?? [];

    for (const m of movies) {
      const title = m.title_long || m.title;
      const poster = m.medium_cover_image || m.small_cover_image || "";
      const torrents = Array.isArray(m.torrents) ? m.torrents : [];
      const best = torrents[0];
      if (!best?.hash) continue;

      const magnet = `magnet:?xt=urn:btih:${best.hash}&dn=${encodeURIComponent(title)}&${TRACKERS}`;
      items.push({
        id: Buffer.from(
          JSON.stringify({
            title,
            poster,
            year: m.year,
            rating: m.rating,
            torrents: torrents.map((t: { quality: string; size: string; seeds: number; hash: string }) => ({
              quality: t.quality,
              size: t.size,
              seeds: t.seeds,
              magnet: `magnet:?xt=urn:btih:${t.hash}&dn=${encodeURIComponent(title)}&${TRACKERS}`,
            })),
            magnet,
          }),
          "utf8"
        ).toString("base64url"),
        addonId: "torrent",
        sourceKey: "yts",
        sourceName: "Torrent",
        title,
        cover: poster,
        mediaType: "video",
        badge: `${best.quality || "HD"} · ${best.seeds ?? 0}s`,
        nsfw: false,
      });
    }
  } catch {
    // timeout or offline
  }

  return items;
}

export async function getTorrentMeta(id: string): Promise<MetaDetail> {
  const payload = JSON.parse(Buffer.from(id, "base64url").toString("utf8")) as {
    title: string;
    poster: string;
    year?: string | number;
    rating?: number;
    torrents: Array<{ quality: string; size: string; seeds: number; magnet: string }>;
  };

  return {
    id,
    addonId: "torrent",
    sourceKey: "yts",
    sourceName: "Torrent",
    title: payload.title,
    cover: payload.poster,
    mediaType: "video",
    description: `Stream directly via WebTorrent (${payload.year ?? ""} · ★ ${payload.rating ?? "—"})`,
    tags: payload.torrents.map((t) => `${t.quality} (${t.size})`),
    episodes: [
      {
        id: "play",
        title: `${payload.title} · Stream`,
        number: 1,
      },
    ],
    suggestions: [],
  };
}

export async function getTorrentStreams(id: string): Promise<StreamOption[]> {
  const payload = JSON.parse(Buffer.from(id, "base64url").toString("utf8")) as {
    torrents: Array<{ quality: string; size: string; seeds: number; magnet: string }>;
  };

  return payload.torrents.map((t) => ({
    label: `${t.quality} · ${t.size} (${t.seeds} seeds)`,
    sourceName: "WebTorrent",
    url: `/api/torrent/stream?magnet=${encodeURIComponent(t.magnet)}`,
    kind: "torrent",
  }));
}
