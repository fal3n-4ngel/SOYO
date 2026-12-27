import { NextRequest, NextResponse } from "next/server";
import {
  discoverCatalog,
  getBoardCatalogRows,
} from "@/app/lib/addons/registry";
import type { StremioMediaType } from "@/app/lib/addons/types";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") || "discover";

  if (mode === "board") {
    const rows = await getBoardCatalogRows();
    return NextResponse.json({ rows });
  }

  const query = searchParams.get("q") || "";
  const addonId = searchParams.get("addon") || "all";
  const mediaType = (searchParams.get("type") || "all") as
    | StremioMediaType
    | "all";
  const sourceKey = searchParams.get("source") || "all";
  const page = Math.max(1, Number(searchParams.get("page") || "1"));

  const items = await discoverCatalog({
    query,
    addonId,
    mediaType,
    sourceKey,
    page,
  });

  return NextResponse.json({ items, page });
}
