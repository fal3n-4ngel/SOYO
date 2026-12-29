import { getLibrary } from "@/app/lib/serverUtils";
import type {
  CatalogItem,
  MetaDetail,
  MetaEpisode,
  StreamOption,
} from "./types";

const ANILIST_URL = "https://graphql.anilist.co";

const TRACKERS = [
  "udp://tracker.opentrackr.org:1337/announce",
  "udp://open.demonii.com:1337/announce",
  "udp://tracker.openbittorrent.com:80",
  "udp://tracker.coppersurfer.tk:6969",
]
  .map((t) => `tr=${encodeURIComponent(t)}`)
  .join("&");

interface AniListMedia {
  id: number;
  title: { romaji?: string; english?: string };
  coverImage?: { large?: string; extraLarge?: string };
  description?: string;
  episodes?: number | null;
  isAdult?: boolean;
  status?: string;
  genres?: string[];
  studios?: { nodes?: Array<{ name: string }> };
  recommendations?: {
    nodes?: Array<{
      mediaRecommendation?: AniListMedia | null;
    }>;
  };
}

async function queryAniList<T>(
  query: string,
  variables: Record<string, unknown>
): Promise<T> {
  const res = await fetch(ANILIST_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
  const json = (await res.json()) as { data: T };
  return json.data;
}

function stripHtml(raw: string | undefined): string {
  if (!raw) return "";
  return raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function toCatalogItem(m: AniListMedia): CatalogItem {
  const title = m.title.english || m.title.romaji || `Anime #${m.id}`;
  return {
    id: String(m.id),
    addonId: "aniyomi",
    sourceKey: "anilist",
    sourceName: "AniList · Nyaa",
    title,
    cover: m.coverImage?.extraLarge || m.coverImage?.large || "",
    mediaType: "anime",
    badge: m.episodes ? `${m.episodes} EP` : "ANIME",
    nsfw: false,
  };
}

export async function getAniyomiCatalog(
  query = "",
  page = 1
): Promise<CatalogItem[]> {
  try {
    if (query.trim()) {
      const data = await queryAniList<{ Page: { media: AniListMedia[] } }>(
        `query ($search: String, $page: Int) {
          Page(page: $page, perPage: 20) {
            media(type: ANIME, search: $search, sort: POPULARITY_DESC) {
              id
              title { romaji english }
              coverImage { large }
              episodes
            }
          }
        }`,
        { search: query.trim(), page }
      );
      return (data.Page?.media || []).map(toCatalogItem);
    }

    const data = await queryAniList<{ Page: { media: AniListMedia[] } }>(
      `query ($page: Int) {
        Page(page: $page, perPage: 18) {
          media(type: ANIME, sort: TRENDING_DESC) {
            id
            title { romaji english }
            coverImage { large }
            episodes
          }
        }
      }`,
      { page }
    );
    return (data.Page?.media || []).map(toCatalogItem);
  } catch {
    return [];
  }
}

export async function getAniyomiMeta(id: string): Promise<MetaDetail> {
  const numId = Number(id);
  const data = await queryAniList<{ Media: AniListMedia }>(
    `query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        title { romaji english }
        coverImage { large extraLarge }
        description
        episodes
        isAdult
        status
        genres
        studios(isMain: true) { nodes { name } }
        recommendations(perPage: 8, sort: RATING_DESC) {
          nodes {
            mediaRecommendation {
              id
              title { romaji english }
              coverImage { large }
              episodes
            }
          }
        }
      }
    }`,
    { id: numId }
  );

  const m = data.Media;
  const title = m.title.english || m.title.romaji || `Anime #${id}`;
  const totalEps = Math.min(Math.max(m.episodes || 12, 1), 100);
  const episodes: MetaEpisode[] = Array.from({ length: totalEps }, (_, i) => ({
    id: `${title}::${i + 1}::${m.isAdult ? "1" : "0"}`,
    title: `Episode ${i + 1}`,
    number: i + 1,
  }));

  const suggestions: CatalogItem[] = (m.recommendations?.nodes || [])
    .map((n) => n.mediaRecommendation)
    .filter((rec): rec is AniListMedia => Boolean(rec))
    .map(toCatalogItem);

  return {
    id: String(m.id),
    addonId: "aniyomi",
    sourceKey: "anilist",
    sourceName: "AniList · Nyaa",
    title,
    cover: m.coverImage?.extraLarge || m.coverImage?.large || "",
    mediaType: "anime",
    author: m.studios?.nodes?.[0]?.name,
    description: stripHtml(m.description),
    status: m.status,
    tags: m.genres || [],
    episodes,
    suggestions,
  };
}

interface NyaaItem {
  title: string;
  infoHash: string;
  seeders: number;
  size: string;
}

async function searchNyaa(query: string, adult = false): Promise<NyaaItem[]> {
  try {
    const host = adult ? "https://sukebei.nyaa.si" : "https://nyaa.si";
    const cat = adult ? "1_1" : "1_2";
    const url = `${host}/?page=rss&q=${encodeURIComponent(query)}&c=${cat}&s=seeders&o=desc`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items: NyaaItem[] = [];
    const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

    for (const block of blocks.slice(0, 12)) {
      const titleMatch = /<title>([\s\S]*?)<\/title>/.exec(block);
      const hashMatch = /<nyaa:infoHash>([a-fA-F0-9]{40})<\/nyaa:infoHash>/.exec(block);
      const seedMatch = /<nyaa:seeders>(\d+)<\/nyaa:seeders>/.exec(block);
      const sizeMatch = /<nyaa:size>([\s\S]*?)<\/nyaa:size>/.exec(block);
      if (!titleMatch || !hashMatch) continue;
      items.push({
        title: titleMatch[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim(),
        infoHash: hashMatch[1],
        seeders: Number(seedMatch?.[1] || 0),
        size: sizeMatch?.[1] || "",
      });
    }
    return items.sort((a, b) => b.seeders - a.seeders);
  } catch {
    return [];
  }
}

export async function getAniyomiStreams(
  id: string,
  episodeId: string
): Promise<StreamOption[]> {
  const [animeTitle, epStr, adultFlag] = episodeId.split("::");
  const epNum = Number(epStr || 1);
  const epPad = String(epNum).padStart(2, "0");
  const isAdult = adultFlag === "1";
  const streams: StreamOption[] = [];

  // 1. Check local PC drive first
  try {
    const localMovies = await getLibrary(false);
    const needle = animeTitle.toLowerCase().slice(0, 16);
    const matching = localMovies.filter((m) => {
      const lower = m.name.toLowerCase();
      return (
        lower.includes(needle) &&
        (lower.includes(`e${epPad}`) ||
          lower.includes(` ${epPad} `) ||
          lower.includes(`- ${epPad}`))
      );
    });
    for (const m of matching.slice(0, 2)) {
      streams.push({
        label: `Local File · ${m.name}`,
        sourceName: "Local Drive",
        url: `/api/stream/${encodeURIComponent(m.name)}`,
        kind: "video",
      });
    }
  } catch {
    // ignore
  }

  // 2. Query Nyaa.si (or Sukebei for 18+ anime)
  const cleanTitle = animeTitle
    .replace(/[^\w\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const shortTitle = cleanTitle.split(" ").slice(0, 3).join(" ");

  let nyaa = await searchNyaa(`${cleanTitle} ${epPad}`, isAdult);
  if (nyaa.length === 0 && shortTitle !== cleanTitle) {
    nyaa = await searchNyaa(`${shortTitle} ${epPad}`, isAdult);
  }
  if (nyaa.length === 0) {
    nyaa = await searchNyaa(shortTitle, isAdult);
  }

  for (const item of nyaa.slice(0, 8)) {
    const magnet = `magnet:?xt=urn:btih:${item.infoHash}&dn=${encodeURIComponent(item.title)}&${TRACKERS}`;
    streams.push({
      label: `${item.title} (${item.size} · ${item.seeders} seeds)`,
      sourceName: isAdult ? "Sukebei · WebTorrent" : "Nyaa · WebTorrent",
      url: `/api/torrent/stream?magnet=${encodeURIComponent(magnet)}&ep=${epNum}`,
      kind: "torrent",
    });
  }

  return streams;
}
