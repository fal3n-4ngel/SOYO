import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/app/lib/yume/db";
import { getAllPlugins, isSourceEnabledByDefault } from "@/app/lib/yume/plugins/registry";

export async function GET() {
  const db = getDb();
  const rows = db
    .prepare("SELECT source_key, enabled FROM sources_state")
    .all() as Array<{ source_key: string; enabled: number }>;
  const stateMap = new Map(rows.map((r) => [r.source_key, r.enabled === 1]));

  const sources = getAllPlugins().map((p) => ({
    ...p.manifest,
    enabled: stateMap.has(p.manifest.key)
      ? stateMap.get(p.manifest.key)!
      : isSourceEnabledByDefault(p.manifest.key),
  }));

  return NextResponse.json({ sources });
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { sourceKey?: string; enabled?: boolean };
  if (!body.sourceKey || typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const db = getDb();
  db.prepare(
    `INSERT INTO sources_state (source_key, enabled, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(source_key) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at`
  ).run(body.sourceKey, body.enabled ? 1 : 0, Date.now());

  return NextResponse.json({ ok: true });
}
