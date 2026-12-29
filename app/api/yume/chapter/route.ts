import { NextRequest, NextResponse } from "next/server";
import { getPlugin } from "@/app/lib/yume/plugins/registry";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sourceKey = searchParams.get("source") || "";
  const id = searchParams.get("id") || "";
  const chapterId = searchParams.get("chapterId") || "";
  const mode = searchParams.get("mode") || "chapter";

  if (!sourceKey || !id || !chapterId) {
    return NextResponse.json(
      { error: "Missing source, id, or chapterId" },
      { status: 400 }
    );
  }

  const plugin = getPlugin(sourceKey);
  if (!plugin) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }

  try {
    if (mode === "media") {
      if (!plugin.media) {
        return NextResponse.json({ streams: [] });
      }
      const media = await plugin.media(id, chapterId);
      return NextResponse.json(media);
    }

    if (!plugin.chapter) {
      return NextResponse.json({ pages: [] });
    }
    const chapter = await plugin.chapter(id, chapterId);
    return NextResponse.json(chapter);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load content" },
      { status: 500 }
    );
  }
}
