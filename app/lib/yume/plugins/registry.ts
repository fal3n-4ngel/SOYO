import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { getPluginsDir } from "../db";
import { assertSafeRemoteUrl } from "../net-guard";
import { demoSourcePlugin } from "./demo-source";
import { localSourcePlugin } from "./local-source";
import { getParkPlugins } from "./park-runtime-host";
import type { SourcePlugin } from "./types";

interface ParkPluginDef {
  key: string;
  name: string;
  version?: string;
  type?: "comic" | "video" | "voice" | "novel";
  mediaTypes?: Array<"comic" | "video" | "voice" | "novel">;
  nsfw?: boolean;
  description?: string;
  color?: string;
  feed?: (page: number) => Promise<unknown>;
  search?: (query: string, page: number, mediaType?: string) => Promise<unknown>;
  detail?: (id: string) => Promise<unknown>;
  chapter?: (id: string, chapterId: string) => Promise<unknown>;
  media?: (id: string, chapterId: string) => Promise<unknown>;
}

function loadUserJsPlugins(): SourcePlugin[] {
  const dir = getPluginsDir();
  if (!fs.existsSync(dir)) return [];

  const loaded: SourcePlugin[] = [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));

  for (const file of files) {
    try {
      const code = fs.readFileSync(path.join(dir, file), "utf8");
      let registered: ParkPluginDef | null = null;

      const httpHelper = {
        async text(url: string, headers: Record<string, string> = {}) {
          const safeUrl = await assertSafeRemoteUrl(url);
          const res = await fetch(safeUrl.toString(), { headers });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return await res.text();
        },
        async json(url: string, headers: Record<string, string> = {}) {
          const txt = await this.text(url, headers);
          return JSON.parse(txt);
        },
      };

      const sandbox = {
        console,
        URL,
        URLSearchParams,
        Park: {
          register(def: ParkPluginDef) {
            registered = def;
          },
        },
        http: httpHelper,
      };

      vm.runInNewContext(code, sandbox, { filename: file, timeout: 2000 });

      if (registered && (registered as ParkPluginDef).key) {
        const def = registered as ParkPluginDef;
        const mediaTypes = def.mediaTypes || (def.type ? [def.type] : ["comic"]);
        loaded.push({
          manifest: {
            key: def.key,
            name: def.name || def.key,
            version: def.version || "1.0.0",
            mediaTypes,
            nsfw: def.nsfw ?? true,
            description: def.description || "User JS plugin",
            color: def.color || "#6366F1",
          },
          feed: async (page) => {
            if (!def.feed) return { items: [], hasNext: false };
            return (await def.feed.call({ http: httpHelper }, page)) as never;
          },
          search: async (query, page, mediaType) => {
            if (!def.search) return { items: [], hasNext: false };
            return (await def.search.call(
              { http: httpHelper },
              query,
              page,
              mediaType
            )) as never;
          },
          detail: async (id) => {
            if (!def.detail) throw new Error("detail() not implemented");
            return (await def.detail.call({ http: httpHelper }, id)) as never;
          },
          chapter: def.chapter
            ? async (id, chapterId) =>
                (await def.chapter!.call({ http: httpHelper }, id, chapterId)) as never
            : undefined,
          media: def.media
            ? async (id, chapterId) =>
                (await def.media!.call({ http: httpHelper }, id, chapterId)) as never
            : undefined,
        });
      }
    } catch (err) {
      console.error(`Failed to load plugin ${file}:`, err);
    }
  }

  return loaded;
}

const DEFAULT_ENABLED = new Set(["local", "nhentai", "hentaiasmr"]);

export function isSourceEnabledByDefault(key: string): boolean {
  return DEFAULT_ENABLED.has(key);
}

export function getAllPlugins(): SourcePlugin[] {
  return [
    localSourcePlugin,
    ...getParkPlugins(),
    ...loadUserJsPlugins(),
  ];
}

export function getPlugin(key: string): SourcePlugin | undefined {
  return getAllPlugins().find((p) => p.manifest.key === key);
}
