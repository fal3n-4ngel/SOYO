export type StremioMediaType = "video" | "anime" | "comic" | "voice" | "novel";

export interface AddonManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  mediaTypes: StremioMediaType[];
  nsfw?: boolean;
  configurable?: boolean;
  comingSoon?: boolean;
  enabled: boolean;
}

export interface CatalogItem {
  id: string;
  addonId: string;
  sourceKey: string;
  sourceName: string;
  title: string;
  cover: string;
  mediaType: StremioMediaType;
  author?: string;
  badge?: string;
  nsfw?: boolean;
  streamUrl?: string;
}

export interface MetaEpisode {
  id: string;
  title: string;
  number: number;
  date?: string;
}

export interface MetaDetail extends CatalogItem {
  description: string;
  status?: string;
  tags: string[];
  episodes: MetaEpisode[];
  suggestions: CatalogItem[];
}

export interface StreamOption {
  label: string;
  sourceName: string;
  url: string;
  kind: "video" | "hls" | "audio" | "torrent" | "comic";
  pages?: Array<{ url: string }>;
}

export interface CatalogRow {
  id: string;
  title: string;
  addonId: string;
  items: CatalogItem[];
}
