import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOMParser } from "linkedom";
import { Cookie, CookieJar, domainMatch } from "tough-cookie";
import { assertSafeRemoteUrl } from "../net-guard";
import type {
  ChapterPages,
  FeedResult,
  MediaStreamInfo,
  MediaType,
  SourceChapter,
  SourceEntryDetail,
  SourceEntrySummary,
  SourceManifest,
  SourcePlugin,
} from "./types";

const UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";

interface IndexEntry {
  key: string;
  name: string;
  version: string;
  type: string;
  category?: string;
  file: string;
  description?: string;
  color?: string;
}

interface ParkGlobal {
  __native: unknown;
  __pending: unknown;
  setup: (key: string, state: Record<string, unknown>) => Promise<Record<string, unknown>>;
  invoke: (
    key: string,
    method: string,
    args: unknown[]
  ) => Promise<{
    ok: boolean;
    value?: unknown;
    json?: string;
    error?: { code?: string; message?: string; params?: Record<string, string> };
  }>;
}

const jars = new Map<string, CookieJar>();
const persistedState = new Map<string, unknown>();
const loadedManifests = new Map<string, Record<string, unknown>>();
let parkInitialized = false;

function getCookieJar(source: string): CookieJar {
  let jar = jars.get(source);
  if (!jar) {
    jar = new CookieJar();
    jars.set(source, jar);
  }
  return jar;
}

function getParkRoot(): string {
  return path.join(process.cwd(), "park-sources");
}

function ensureParkRuntime(): ParkGlobal {
  const g = globalThis as unknown as {
    DOMParser?: unknown;
    Park?: ParkGlobal;
  };

  if (parkInitialized && g.Park) return g.Park;

  g.DOMParser = DOMParser;

  const nativeBridge = {
    async request(o: {
      source?: string;
      url: string;
      method?: string;
      body?: string;
      bodyBase64?: string;
      headers?: Record<string, string>;
      timeout?: number;
      followRedirects?: boolean;
      responseType?: string;
    }) {
      const safeUrl = await assertSafeRemoteUrl(o.url);
      const jar = getCookieJar(o.source || "");
      const cookieHeader = jar.getCookieStringSync(safeUrl.toString());
      const headers: Record<string, string> = {
        "User-Agent": UA,
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        ...(o.headers || {}),
      };

      const body =
        o.bodyBase64 !== undefined
          ? Buffer.from(o.bodyBase64, "base64")
          : o.body;

      const res = await fetch(safeUrl.toString(), {
        method: o.method || "GET",
        headers,
        body: o.method && !["GET", "HEAD"].includes(o.method.toUpperCase()) ? body : undefined,
        redirect: o.followRedirects === false ? "manual" : "follow",
        signal: AbortSignal.timeout(o.timeout || 20000),
      });

      const setCookies =
        typeof res.headers.getSetCookie === "function"
          ? res.headers.getSetCookie()
          : [];
      for (const sc of setCookies) {
        try {
          jar.setCookieSync(sc, res.url || safeUrl.toString());
        } catch {
          // ignore invalid cookies
        }
      }

      const outHeaders: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        outHeaders[k] = v;
      });

      const respBody =
        o.responseType === "base64"
          ? Buffer.from(await res.arrayBuffer()).toString("base64")
          : await res.text();

      return {
        status: res.status,
        headers: outHeaders,
        body: respBody,
        url: res.url || safeUrl.toString(),
      };
    },

    async crypto(op: string, a: Record<string, unknown>) {
      switch (op) {
        case "randomBytes":
          return Array.from(crypto.randomBytes(Number(a.length || 16)));
        case "digestBytes":
          return Array.from(
            crypto
              .createHash(String(a.algorithm || "sha256"))
              .update(Buffer.from((a.bytes as number[]) || []))
              .digest()
          );
        case "md5Hex":
          return Array.isArray(a.text)
            ? a.text.map((t) =>
                crypto.createHash("md5").update(String(t), "utf8").digest("hex")
              )
            : crypto.createHash("md5").update(String(a.text || ""), "utf8").digest("hex");
        case "sha256Hex":
          return crypto
            .createHash("sha256")
            .update(String(a.text || ""), "utf8")
            .digest("hex");
        case "hmacSha256Hex":
          return crypto
            .createHmac("sha256", Buffer.from(String(a.key || ""), "utf8"))
            .update(String(a.text || ""), "utf8")
            .digest("hex");
        case "aesEcbDecrypt": {
          const decipher = crypto.createDecipheriv(
            "aes-128-ecb",
            Buffer.from(String(a.key || ""), "utf8"),
            null
          );
          return Buffer.concat([
            decipher.update(Buffer.from(String(a.dataBase64 || ""), "base64")),
            decipher.final(),
          ]).toString("utf8");
        }
        default:
          throw new Error(`Unsupported crypto op: ${op}`);
      }
    },

    async cookies(op: string, a: { source?: string; url: string; cookies?: Record<string, string> }) {
      const jar = getCookieJar(a.source || "");
      if (op === "get") {
        const out: Record<string, string> = {};
        for (const c of jar.getCookiesSync(a.url)) {
          if (!Object.hasOwn(out, c.key)) out[c.key] = c.value;
        }
        return out;
      }
      if (op === "set") {
        for (const [k, v] of Object.entries(a.cookies || {})) {
          jar.setCookieSync(
            new Cookie({
              key: k,
              value: String(v),
              path: "/",
              secure: new URL(a.url).protocol === "https:",
            }),
            a.url
          );
        }
        return true;
      }
      if (op === "clear") {
        const host = new URL(a.url).hostname;
        for (const rawCookie of jar.serializeSync().cookies) {
          const c = rawCookie as {
            domain?: string | null;
            path?: string | null;
            key?: string;
            hostOnly?: boolean;
          };
          const dom = c.domain ?? null;
          if (dom === host || (!c.hostOnly && domainMatch(host, dom || ""))) {
            await jar.store.removeCookie(dom, c.path ?? null, c.key || "");
          }
        }
        return true;
      }
      return null;
    },

    persist(key: string, data: unknown) {
      persistedState.set(key, data);
    },

    log() {
      // suppressed by default
    },
  };

  g.Park = { __native: nativeBridge } as unknown as ParkGlobal;
  const runtimePath = path.join(getParkRoot(), "park_runtime.js");
  vm.runInThisContext(fs.readFileSync(runtimePath, "utf8"), {
    filename: "park_runtime.js",
  });
  parkInitialized = true;
  return g.Park!;
}

async function ensureSourceLoaded(entry: IndexEntry): Promise<Record<string, unknown>> {
  const existing = loadedManifests.get(entry.key);
  if (existing) return existing;

  const Park = ensureParkRuntime();
  const filePath = path.join(getParkRoot(), "sources", entry.file);
  const code = fs.readFileSync(filePath, "utf8");
  Park.__pending = null;
  vm.runInThisContext(code, { filename: entry.file });
  const manifest = await Park.setup(entry.key, {});
  loadedManifests.set(entry.key, manifest);
  return manifest;
}

async function invokePark(
  entry: IndexEntry,
  method: string,
  args: unknown[]
): Promise<unknown> {
  await ensureSourceLoaded(entry);
  const Park = ensureParkRuntime();
  const res = await Park.invoke(entry.key, method, args);
  if (!res.ok) {
    let msg = res.error?.message || res.error?.code || "Source error";
    if (res.error?.params) {
      for (const [k, v] of Object.entries(res.error.params)) {
        msg = msg.replaceAll(`{${k}}`, v);
      }
    }
    const err = new Error(msg) as Error & { code?: string };
    err.code = res.error?.code;
    throw err;
  }
  return res.value !== undefined
    ? res.value
    : res.json
      ? JSON.parse(res.json)
      : null;
}

function proxyUrl(rawUrl: string | undefined, referer?: string): string {
  if (!rawUrl) return "";
  if (rawUrl.startsWith("data:") || rawUrl.startsWith("/api/")) return rawUrl;
  const params = new URLSearchParams({ url: rawUrl });
  if (referer) params.set("referer", referer);
  return `/api/yume/proxy?${params.toString()}`;
}

function mapMediaType(t: string): MediaType {
  if (t === "video" || t === "voice" || t === "novel") return t;
  return "comic";
}

function buildParkPlugin(entry: IndexEntry): SourcePlugin {
  const mediaType = mapMediaType(entry.type);
  const manifest: SourceManifest = {
    key: entry.key,
    name: entry.name,
    version: entry.version,
    mediaTypes: [mediaType],
    nsfw: true,
    description: entry.description || "Hentai-Park live source",
    color: entry.color || "#6e675c",
  };

  return {
    manifest,

    async feed(page: number): Promise<FeedResult> {
      const m = await ensureSourceLoaded(entry);
      const feeds = (m.feeds as Array<{ key: string }>) || [];
      const feedKey = (m.defaultFeed as string) || feeds[0]?.key || "latest";
      const imageHeaders = (m.imageHeaders as Record<string, string>) || {};
      const referer = imageHeaders.Referer || imageHeaders.referer || (m.homepage as string);

      const res = (await invokePark(entry, "feed", [feedKey, { page }])) as {
        items?: Array<Record<string, unknown>>;
        hasNext?: boolean;
      };

      const items: SourceEntrySummary[] = (res?.items || []).map((it) => ({
        id: String(it.id ?? ""),
        sourceKey: entry.key,
        title: String(it.title ?? "Untitled"),
        cover: proxyUrl(it.cover ? String(it.cover) : "", referer),
        mediaType,
        author: it.author ? String(it.author) : undefined,
        tags: Array.isArray(it.tags) ? it.tags.map(String) : undefined,
        badge: it.badge ? String(it.badge) : entry.name,
        nsfw: true,
      }));

      return { items, hasNext: Boolean(res?.hasNext) };
    },

    async search(query: string, page: number): Promise<FeedResult> {
      const m = await ensureSourceLoaded(entry);
      const imageHeaders = (m.imageHeaders as Record<string, string>) || {};
      const referer = imageHeaders.Referer || imageHeaders.referer || (m.homepage as string);

      const res = (await invokePark(entry, "search", [{ keyword: query, page }])) as {
        items?: Array<Record<string, unknown>>;
        hasNext?: boolean;
      };

      const items: SourceEntrySummary[] = (res?.items || []).map((it) => ({
        id: String(it.id ?? ""),
        sourceKey: entry.key,
        title: String(it.title ?? "Untitled"),
        cover: proxyUrl(it.cover ? String(it.cover) : "", referer),
        mediaType,
        author: it.author ? String(it.author) : undefined,
        tags: Array.isArray(it.tags) ? it.tags.map(String) : undefined,
        badge: it.badge ? String(it.badge) : entry.name,
        nsfw: true,
      }));

      return { items, hasNext: Boolean(res?.hasNext) };
    },

    async detail(id: string): Promise<SourceEntryDetail> {
      const m = await ensureSourceLoaded(entry);
      const imageHeaders = (m.imageHeaders as Record<string, string>) || {};
      const referer = imageHeaders.Referer || imageHeaders.referer || (m.homepage as string);

      let d: Record<string, unknown> = {};
      try {
        d = (await invokePark(entry, "detail", [id])) as Record<string, unknown>;
      } catch (err) {
        const code = (err as { code?: string })?.code;
        if (code !== "UNSUPPORTED") throw err;
        // Archive/feed-only plugins (e.g. createVoiceArchive) may not implement detail()
        d = { id, title: decodeURIComponent(id.split("/").pop() || id) };
        if (mediaType === "voice") {
          d.voiceRoot = { id };
        }
      }
      const rawChapters =
        (d.chapters as Array<Record<string, unknown>>) ||
        (d.episodes as Array<Record<string, unknown>>) ||
        [];

      let chapters: SourceChapter[] =
        rawChapters.length > 0
          ? rawChapters.map((c, idx) => ({
              id: String(c.id ?? idx),
              title: String(c.title ?? c.name ?? `Chapter ${idx + 1}`),
              number: idx + 1,
              date: c.date ? String(c.date) : undefined,
            }))
          : [];

      // Hentai-Park voice plugins expose tracks via voiceDirectory(id, voiceRoot.id)
      if (chapters.length === 0 && d.voiceRoot && typeof d.voiceRoot === "object") {
        const rootId = String((d.voiceRoot as Record<string, unknown>).id ?? id);
        try {
          const dir = (await invokePark(entry, "voiceDirectory", [id, rootId])) as {
            items?: Array<Record<string, unknown>>;
          };
          const playable = (dir?.items || []).filter(
            (it) => it.type === "audio" || it.type === "video"
          );
          chapters = playable.map((it, idx) => ({
            id: String(it.id ?? idx),
            title: String(it.name ?? `Track ${idx + 1}`),
            number: idx + 1,
          }));
        } catch {
          // fallback if directory fails
        }
      }

      if (chapters.length === 0) {
        chapters = [{ id, title: String(d.title || "Play / Read"), number: 1 }];
      }

      const rawRelated = (d.related as Array<Record<string, unknown>>) || [];
      const suggestions: SourceEntrySummary[] = rawRelated.slice(0, 8).map((r) => ({
        id: String(r.id ?? ""),
        sourceKey: entry.key,
        title: String(r.title ?? ""),
        cover: proxyUrl(r.cover ? String(r.cover) : "", referer),
        mediaType,
        nsfw: true,
      }));

      return {
        id: String(d.id ?? id),
        sourceKey: entry.key,
        title: String(d.title ?? "Untitled"),
        cover: proxyUrl(d.cover ? String(d.cover) : "", referer),
        mediaType,
        author: d.author ? String(d.author) : undefined,
        description: d.description ? String(d.description) : "",
        tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
        status: d.status ? String(d.status) : undefined,
        nsfw: true,
        chapters,
        suggestions,
      };
    },

    async chapter(id: string, chapterId: string): Promise<ChapterPages> {
      const m = await ensureSourceLoaded(entry);
      const imageHeaders = (m.imageHeaders as Record<string, string>) || {};
      const referer = imageHeaders.Referer || imageHeaders.referer || (m.homepage as string);

      const res = (await invokePark(entry, "chapter", [id, chapterId])) as {
        pages?: Array<string | { url: string }>;
      };

      const pages = (res?.pages || []).map((p) => {
        const raw = typeof p === "string" ? p : p.url;
        return { url: proxyUrl(raw, referer) };
      });

      return { pages };
    },

    async media(id: string, chapterId: string): Promise<MediaStreamInfo> {
      const m = await ensureSourceLoaded(entry);
      const defaultReferer = (m.homepage as string) || "";
      const res = await invokePark(entry, "videos", [id, chapterId]);

      const rawList = Array.isArray(res)
        ? (res as Array<Record<string, unknown>>)
        : ((res as { sources?: Array<Record<string, unknown>> })?.sources || []);

      return {
        streams: rawList
          .filter((s) => typeof s.url === "string" && s.url.length > 0)
          .map((s) => {
            const rawUrl = String(s.url);
            const hdrs = (s.headers as Record<string, string>) || {};
            const ref = hdrs.Referer || hdrs.referer || defaultReferer;
            const fmt = String(s.format || "").toLowerCase();
            const isAudio =
              mediaType === "voice" &&
              !rawUrl.includes(".mp4") &&
              !rawUrl.includes(".m3u8") &&
              fmt !== "mp4" &&
              fmt !== "hls";

            return {
              label: String(s.label || "Default"),
              url: proxyUrl(rawUrl, ref),
              format: isAudio
                ? "audio"
                : fmt === "hls" || rawUrl.includes(".m3u8")
                  ? "hls"
                  : "mp4",
            };
          }),
      };
    },
  };
}

let cachedPlugins: SourcePlugin[] | null = null;

export function getParkPlugins(): SourcePlugin[] {
  if (cachedPlugins) return cachedPlugins;
  const idxPath = path.join(getParkRoot(), "sources", "index.json");
  if (!fs.existsSync(idxPath)) return [];

  const raw = JSON.parse(fs.readFileSync(idxPath, "utf8")) as {
    sources: IndexEntry[];
  };
  const supported = new Set(["comic", "video", "voice", "novel"]);
  cachedPlugins = raw.sources
    .filter((s) => supported.has(s.type) && fs.existsSync(path.join(getParkRoot(), "sources", s.file)))
    .map(buildParkPlugin);
  return cachedPlugins;
}
