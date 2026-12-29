import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/app/lib/yume/db";
import { getAllPlugins, isSourceEnabledByDefault } from "@/app/lib/yume/plugins/registry";
import type { MediaType, SourceEntrySummary } from "@/app/lib/yume/plugins/types";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const sourceFilter = searchParams.get("source") || "all";
  const mediaType = (searchParams.get("type") || "all") as MediaType | "all";
  const page = Math.max(1, Number(searchParams.get("page") || "1"));

  const db = getDb();
  const stateRows = db
    .prepare("SELECT source_key, enabled FROM sources_state")
    .all() as Array<{ source_key: string; enabled: number }>;
  const stateMap = new Map(stateRows.map((r) => [r.source_key, r.enabled === 1]));

  const plugins = getAllPlugins().filter((p) => {
    const enabled = stateMap.has(p.manifest.key)
      ? stateMap.get(p.manifest.key)!
      : isSourceEnabledByDefault(p.manifest.key);
    if (!enabled) return false;
    if (sourceFilter !== "all" && p.manifest.key !== sourceFilter) return false;
    if (mediaType !== "all" && !p.manifest.mediaTypes.includes(mediaType)) return false;
    return true;
  });

  const results = await Promise.allSettled(
    plugins.map(async (p) => {
      const res = q
        ? await p.search(q, page, mediaType)
        : await p.feed(page);
      return res.items.filter(
        (item) => mediaType === "all" || item.mediaType === mediaType
      );
    })
  );

  const items: SourceEntrySummary[] = [];
  const errors: string[] = [];

  results.forEach((res, idx) => {
    if (res.status === "fulfilled") {
      items.push(...res.value);
    } else {
      errors.push(`${plugins[idx].manifest.key}: ${String(res.reason)}`);
    }
  });

  return NextResponse.json({ items, errors, page });
}
