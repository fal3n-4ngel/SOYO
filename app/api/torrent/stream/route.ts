import { NextRequest, NextResponse } from "next/server";
import { addTorrent, getTorrent } from "@/app/lib/torrentEngine";

export const dynamic = "force-dynamic";

const VIDEO_EXT_RE = /\.(mp4|mkv|webm|avi|mov|m4v)$/i;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    let hash = searchParams.get("hash");
    const magnet = searchParams.get("magnet");
    const epParam = searchParams.get("ep");
    const fileIndexParam = searchParams.get("file");

    if (!hash && magnet) {
      const m = /btih:([a-fA-F0-9]{40}|[a-zA-Z2-7]{32})/i.exec(magnet);
      if (m) hash = m[1];
      let existing = hash ? await getTorrent(hash) : null;
      if (!existing || !existing.files || existing.files.length === 0) {
        const added = await addTorrent(magnet);
        hash = added.infoHash;
      }
    }

    if (!hash) {
      return NextResponse.json({ error: "Torrent info hash or magnet is required" }, { status: 400 });
    }

    const torrent = await getTorrent(hash);
    if (!torrent || !torrent.files || torrent.files.length === 0) {
      return NextResponse.json({ error: "Torrent not found or metadata not loaded" }, { status: 404 });
    }

    let file: any = null;
    if (fileIndexParam !== null) {
      file = torrent.files[parseInt(fileIndexParam, 10)];
    }

    if (!file && epParam) {
      const epNum = parseInt(epParam, 10);
      const pad = String(epNum).padStart(2, "0");
      const epRegex = new RegExp(`(?:e0*${epNum}|\\b0*${epNum}\\b|\\s-\\s*${pad})`, "i");
      const videoFiles = torrent.files.filter((f: any) => VIDEO_EXT_RE.test(f.name));
      file = videoFiles.find((f: any) => epRegex.test(f.name)) || videoFiles[epNum - 1];
    }

    if (!file) {
      const videoFiles = torrent.files.filter((f: any) => VIDEO_EXT_RE.test(f.name));
      const pool = videoFiles.length > 0 ? videoFiles : torrent.files;
      file = pool.reduce((max: any, f: any) => (f.length > max.length ? f : max), pool[0]);
    }

    const fileSize = file.length;
    const range = request.headers.get("range");

    let start = 0;
    let end = fileSize - 1;

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      start = parseInt(parts[0], 10);
      end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    }

    const chunksize = end - start + 1;
    const stream = file.createReadStream({ start, end });

    // Convert Node.js ReadableStream to Web ReadableStream for NextResponse
    const webStream = new ReadableStream({
      start(controller) {
        stream.on("data", (chunk: Buffer) => controller.enqueue(chunk));
        stream.on("end", () => controller.close());
        stream.on("error", (err: any) => controller.error(err));
      },
      cancel() {
        stream.destroy();
      },
    });

    let contentType = "video/mp4";
    const nameLower = file.name.toLowerCase();
    if (nameLower.endsWith(".webm")) contentType = "video/webm";
    else if (nameLower.endsWith(".ogg") || nameLower.endsWith(".ogv")) contentType = "video/ogg";
    else if (nameLower.endsWith(".mkv")) contentType = "video/mp4"; // Serve MP4/H.264 stream container for MKV in HTML5 video

    return new NextResponse(webStream, {
      status: range ? 206 : 200,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunksize.toString(),
        "Content-Type": contentType,
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  } catch (error) {
    console.error("[soyo] Torrent stream error:", error);
    return NextResponse.json({ error: "Torrent stream failed" }, { status: 500 });
  }
}
