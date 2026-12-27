import { NextRequest, NextResponse } from "next/server";
import { assertSafeRemoteUrl } from "@/app/lib/yume/net-guard";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const target = searchParams.get("url") || "";
  const referer = searchParams.get("referer") || "";

  if (!target) {
    return NextResponse.json({ error: "Missing url" }, { status: 400 });
  }

  try {
    const safeUrl = await assertSafeRemoteUrl(target);
    const headers: Record<string, string> = {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36",
    };
    if (referer) headers["Referer"] = referer;
    const range = req.headers.get("range");
    if (range) headers["Range"] = range;

    const upstream = await fetch(safeUrl.toString(), {
      headers,
      redirect: "manual",
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      return NextResponse.json(
        { error: "Cross-origin redirects are blocked by proxy policy" },
        { status: 502 }
      );
    }

    const resHeaders = new Headers();
    const ct = upstream.headers.get("content-type");
    if (ct) resHeaders.set("Content-Type", ct);
    const cr = upstream.headers.get("content-range");
    if (cr) resHeaders.set("Content-Range", cr);
    const cl = upstream.headers.get("content-length");
    if (cl) resHeaders.set("Content-Length", cl);
    resHeaders.set("Cache-Control", "private, max-age=1800");

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: resHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Proxy request failed" },
      { status: 400 }
    );
  }
}
