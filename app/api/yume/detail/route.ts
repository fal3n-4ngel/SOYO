import { NextRequest, NextResponse } from "next/server";
import { getPlugin } from "@/app/lib/yume/plugins/registry";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sourceKey = searchParams.get("source") || "";
  const id = searchParams.get("id") || "";

  if (!sourceKey || !id) {
    return NextResponse.json({ error: "Missing source or id" }, { status: 400 });
  }

  const plugin = getPlugin(sourceKey);
  if (!plugin) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }

  try {
    const detail = await plugin.detail(id);
    return NextResponse.json({ detail });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load detail" },
      { status: 500 }
    );
  }
}
