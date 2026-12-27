export type MediaType = "comic" | "video" | "voice" | "novel";

export interface SourceEntrySummary {
  id: string;
  sourceKey: string;
  title: string;
  cover: string;
  mediaType: MediaType;
  author?: string;
  tags?: string[];
  badge?: string;
  nsfw?: boolean;
  latestChapter?: string;
}

export interface SourceChapter {
  id: string;
  title: string;
  number?: number;
  date?: string;
  durationSec?: number;
}

export interface SourceEntryDetail extends SourceEntrySummary {
  description: string;
  status?: string;
  chapters: SourceChapter[];
  suggestions?: SourceEntrySummary[];
}

export interface ChapterPages {
  pages: Array<{
    url: string;
    headers?: Record<string, string>;
  }>;
}

export interface MediaStreamInfo {
  streams: Array<{
    label: string;
    url: string;
    format: "mp4" | "hls" | "audio";
    headers?: Record<string, string>;
  }>;
}

export interface FeedResult {
  items: SourceEntrySummary[];
  hasNext: boolean;
}

export interface SourceManifest {
  key: string;
  name: string;
  version: string;
  mediaTypes: MediaType[];
  nsfw: boolean;
  description: string;
  color: string;
  isLocal?: boolean;
}

export interface SourcePlugin {
  manifest: SourceManifest;
  feed(page: number): Promise<FeedResult>;
  search(query: string, page: number, mediaType?: MediaType | "all"): Promise<FeedResult>;
  detail(id: string): Promise<SourceEntryDetail>;
  chapter?(id: string, chapterId: string): Promise<ChapterPages>;
  media?(id: string, chapterId: string): Promise<MediaStreamInfo>;
}
