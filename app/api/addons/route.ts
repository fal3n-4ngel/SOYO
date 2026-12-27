import { NextRequest, NextResponse } from "next/server";
import { getSoyoDb, setAddonEnabled } from "@/app/lib/soyo-db";
import { listAddons } from "@/app/lib/addons/registry";
import { getYumeSourceList } from "@/app/lib/addons/yume-addon";

export async function GET() {
  return NextResponse.json({
    addons: listAddons(),
    yumeSources: getYumeSourceList(),
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    action?: "toggleAddon" | "toggleYumeSource";
    addonId?: string;
    enabled?: boolean;
    sourceKey?: string;
    searchEnabled?: boolean;
    feedEnabled?: boolean;
  };

  if (body.action === "toggleYumeSource" && body.sourceKey) {
    const db = getSoyoDb();
    const existing = db
      .prepare(
        "SELECT search_enabled, feed_enabled FROM addon_sources WHERE addon_id = 'yume' AND source_key = ?"
      )
      .get(body.sourceKey) as
      | { search_enabled: number; feed_enabled: number }
      | undefined;

    const searchVal =
      typeof body.searchEnabled === "boolean"
        ? body.searchEnabled
          ? 1
          : 0
        : existing?.search_enabled ?? 1;
    const feedVal =
      typeof body.feedEnabled === "boolean"
        ? body.feedEnabled
          ? 1
          : 0
        : existing?.feed_enabled ?? 0;

    db.prepare(
      `INSERT INTO addon_sources (addon_id, source_key, search_enabled, feed_enabled, updated_at)
       VALUES ('yume', ?, ?, ?, ?)
       ON CONFLICT(addon_id, source_key) DO UPDATE SET
         search_enabled = excluded.search_enabled,
         feed_enabled = excluded.feed_enabled,
         updated_at = excluded.updated_at`
    ).run(body.sourceKey, searchVal, feedVal, Date.now());

    return NextResponse.json({ ok: true });
  }

  if (!body.addonId || typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  setAddonEnabled(body.addonId, body.enabled);
  return NextResponse.json({ ok: true });
}
