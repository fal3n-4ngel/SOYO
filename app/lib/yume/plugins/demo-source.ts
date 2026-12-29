import type {
  ChapterPages,
  FeedResult,
  MediaStreamInfo,
  MediaType,
  SourceEntryDetail,
  SourceEntrySummary,
  SourcePlugin,
} from "./types";

function svgCover(title: string, c1: string, c2: string, tag: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="600" viewBox="0 0 420 600">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="420" height="600" fill="url(#g)"/>
    <circle cx="340" cy="110" r="90" fill="rgba(255,255,255,0.12)"/>
    <circle cx="80" cy="490" r="120" fill="rgba(0,0,0,0.22)"/>
    <rect x="28" y="28" rx="8" ry="8" width="110" height="30" fill="rgba(0,0,0,0.45)"/>
    <text x="83" y="48" font-family="sans-serif" font-size="13" font-weight="bold" fill="#fff" text-anchor="middle">${tag}</text>
    <text x="32" y="485" font-family="sans-serif" font-size="28" font-weight="bold" fill="#fff">${title.slice(0, 20)}</text>
    <text x="32" y="520" font-family="sans-serif" font-size="15" fill="rgba(255,255,255,0.8)">Yume (夢) Showcase</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function svgPage(title: string, pageNum: number, total: number, bg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1200" viewBox="0 0 800 1200">
    <rect width="800" height="1200" fill="${bg}"/>
    <rect x="40" y="40" width="720" height="1120" rx="16" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="4"/>
    <text x="400" y="540" font-family="sans-serif" font-size="42" font-weight="bold" fill="#fff" text-anchor="middle">${title}</text>
    <text x="400" y="610" font-family="sans-serif" font-size="28" fill="rgba(255,255,255,0.75)" text-anchor="middle">Page ${pageNum} / ${total}</text>
    <text x="400" y="670" font-family="sans-serif" font-size="18" fill="rgba(255,255,255,0.5)" text-anchor="middle">Sample reader page — add CBZ files to data/local-media or plugins to plugins/</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const DEMO_ITEMS: SourceEntrySummary[] = [
  {
    id: "crimson-nocturne",
    sourceKey: "showcase",
    title: "Crimson Nocturne",
    mediaType: "comic",
    author: "Studio K",
    cover: svgCover("Crimson Nocturne", "#be123c", "#1e1b4b", "18+ DOUJIN"),
    tags: ["full-color", "romance", "uncensored", "oneshot"],
    badge: "Ch. 3",
    nsfw: true,
    latestChapter: "Chapter 3",
  },
  {
    id: "velvet-afterhours",
    sourceKey: "showcase",
    title: "Velvet Afterhours",
    mediaType: "comic",
    author: "Aoi",
    cover: svgCover("Velvet Afterhours", "#7e22ce", "#0f172a", "WEBTOON"),
    tags: ["webtoon", "drama", "full-color"],
    badge: "Ch. 12",
    nsfw: true,
    latestChapter: "Chapter 12",
  },
  {
    id: "midnight-whisper-asmr",
    sourceKey: "showcase",
    title: "Midnight Whisper ASMR",
    mediaType: "voice",
    author: "Yoru VA",
    cover: svgCover("Midnight Whisper", "#0f766e", "#18181b", "ASMR 18+"),
    tags: ["binaural", "ear-cleaning", "whisper"],
    badge: "Audio",
    nsfw: true,
    latestChapter: "Track 1",
  },
  {
    id: "neon-ova-sample",
    sourceKey: "showcase",
    title: "Neon Nightfall OVA",
    mediaType: "video",
    author: "Studio Park",
    cover: svgCover("Neon Nightfall", "#c2410c", "#111827", "OVA 1080p"),
    tags: ["animation", "uncensored", "subbed"],
    badge: "Ep. 1",
    nsfw: true,
    latestChapter: "Episode 1",
  },
];

export const demoSourcePlugin: SourcePlugin = {
  manifest: {
    key: "showcase",
    name: "Showcase (Demo)",
    version: "1.0.0",
    mediaTypes: ["comic", "video", "voice"],
    nsfw: true,
    description:
      "Built-in demo source to test Feed, Dynamic Cover Theming, Suggestions, Reader modes, and Vault privacy.",
    color: "#E11D48",
  },

  async feed(page: number): Promise<FeedResult> {
    if (page > 1) return { items: [], hasNext: false };
    return { items: DEMO_ITEMS, hasNext: false };
  },

  async search(
    query: string,
    page: number,
    mediaType: MediaType | "all" = "all"
  ): Promise<FeedResult> {
    if (page > 1) return { items: [], hasNext: false };
    const q = query.trim().toLowerCase();
    const items = DEMO_ITEMS.filter((item) => {
      if (mediaType !== "all" && item.mediaType !== mediaType) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(q)) ||
        (item.author || "").toLowerCase().includes(q)
      );
    });
    return { items, hasNext: false };
  },

  async detail(id: string): Promise<SourceEntryDetail> {
    const base = DEMO_ITEMS.find((i) => i.id === id) || DEMO_ITEMS[0];
    const suggestions = DEMO_ITEMS.filter((i) => i.id !== base.id);
    return {
      ...base,
      description:
        "Built-in showcase entry demonstrating Komikku-style cover accent theming, suggestions, merged-source linking, and multi-mode reading/playback.",
      status: "Ongoing",
      chapters:
        base.mediaType === "comic"
          ? [
              { id: "ch-3", title: "Chapter 3 - Climax", number: 3, date: "Today" },
              { id: "ch-2", title: "Chapter 2 - Tension", number: 2, date: "2d ago" },
              { id: "ch-1", title: "Chapter 1 - Prologue", number: 1, date: "5d ago" },
            ]
          : [{ id: "ep-1", title: `${base.title} (Demo Track)`, number: 1, date: "Today" }],
      suggestions,
    };
  },

  async chapter(id: string, chapterId: string): Promise<ChapterPages> {
    const base = DEMO_ITEMS.find((i) => i.id === id) || DEMO_ITEMS[0];
    const palette =
      base.id === "velvet-afterhours"
        ? ["#3b0764", "#1e1b4b", "#311042", "#172554", "#3b0764"]
        : ["#4c0519", "#1e1b4b", "#3f0f2e", "#18181b", "#4c0519"];
    return {
      pages: palette.map((bg, idx) => ({
        url: svgPage(`${base.title} · ${chapterId}`, idx + 1, palette.length, bg),
      })),
    };
  },

  async media(): Promise<MediaStreamInfo> {
    return {
      streams: [],
    };
  },
};
