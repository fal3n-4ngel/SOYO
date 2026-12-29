import { NextRequest, NextResponse } from "next/server";
import { resolveMeta } from "@/app/lib/addons/registry";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const addonId = searchParams.get("addon") || "";
  const id = searchParams.get("id") || "";

  if (!addonId || !id) {
    return NextResponse.json(
      { error: "Missing addon or id" },
      { status: 400 }
    );
  }

  try {
    const meta = await resolveMeta(addonId, id);
    return NextResponse.json({ meta });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load meta" },
      { status: 500 }
    );
  }
}
