import { NextRequest, NextResponse } from "next/server";
import { resolveStreams } from "@/app/lib/addons/registry";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const addonId = searchParams.get("addon") || "";
  const id = searchParams.get("id") || "";
  const episodeId = searchParams.get("episodeId") || "";

  if (!addonId || !id || !episodeId) {
    return NextResponse.json(
      { error: "Missing addon, id, or episodeId" },
      { status: 400 }
    );
  }

  try {
    const streams = await resolveStreams(addonId, id, episodeId);
    return NextResponse.json({ streams });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load streams" },
      { status: 500 }
    );
  }
}
