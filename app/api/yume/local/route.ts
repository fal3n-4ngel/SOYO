import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import AdmZip from "adm-zip";
import { NextRequest, NextResponse } from "next/server";
import { getDataDir } from "@/app/lib/yume/db";
import { decodeLocalId } from "@/app/lib/yume/plugins/local-source";

const execFileAsync = promisify(execFile);
const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);

function mimeForExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".avif":
      return "image/avif";
    case ".mp4":
      return "video/mp4";
    case ".webm":
      return "video/webm";
    case ".mkv":
      return "video/x-matroska";
    case ".avi":
      return "video/x-msvideo";
    case ".mp3":
      return "audio/mpeg";
    case ".wav":
      return "audio/wav";
    case ".flac":
      return "audio/flac";
    case ".ogg":
      return "audio/ogg";
    case ".m4a":
      return "audio/mp4";
    default:
      return "application/octet-stream";
  }
}

function fallbackVideoThumbSvg(title: string): string {
  const safe = title.replace(/[<>&"']/g, "").slice(0, 24);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="600" viewBox="0 0 420 600">
    <rect width="420" height="600" fill="#e7decb"/>
    <circle cx="210" cy="260" r="46" fill="#23201c"/>
    <polygon points="198,240 198,280 232,260" fill="#f5efe2"/>
    <text x="210" y="355" font-family="sans-serif" font-size="18" font-weight="500" fill="#1f1d1a" text-anchor="middle">${safe}</text>
    <text x="210" y="382" font-family="sans-serif" font-size="12" fill="#6e675c" text-anchor="middle">LOCAL VIDEO</text>
  </svg>`;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";
  const entry = searchParams.get("entry") || "";
  const cover = searchParams.get("cover") === "1";
  const thumb = searchParams.get("thumb") === "1";
  const stream = searchParams.get("stream") === "1";

  const resolved = decodeLocalId(id);
  if (!resolved || !fs.existsSync(resolved)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const stat = fs.statSync(resolved);

  if (thumb && !stat.isDirectory()) {
    const thumbDir = path.join(getDataDir(), "thumbs");
    if (!fs.existsSync(thumbDir)) fs.mkdirSync(thumbDir, { recursive: true });
    const hash = crypto.createHash("md5").update(resolved).digest("hex");
    const thumbPath = path.join(thumbDir, `${hash}.jpg`);

    if (fs.existsSync(thumbPath)) {
      return new NextResponse(fs.readFileSync(thumbPath), {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "private, max-age=86400",
        },
      });
    }

    try {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-ss",
          "00:00:05",
          "-i",
          resolved,
          "-vframes",
          "1",
          "-vf",
          "scale=420:-1",
          thumbPath,
        ],
        { timeout: 5000 }
      );
      if (fs.existsSync(thumbPath)) {
        return new NextResponse(fs.readFileSync(thumbPath), {
          headers: {
            "Content-Type": "image/jpeg",
            "Cache-Control": "private, max-age=86400",
          },
        });
      }
    } catch {
      // ffmpeg not installed or failed; return clean washi SVG card
    }

    return new NextResponse(fallbackVideoThumbSvg(path.basename(resolved)), {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "private, max-age=3600",
      },
    });
  }

  if (stat.isDirectory()) {
    if (!entry) return NextResponse.json({ error: "Missing entry" }, { status: 400 });
    const target = path.resolve(resolved, entry);
    if (!target.startsWith(resolved + path.sep) || !fs.existsSync(target)) {
      return NextResponse.json({ error: "Invalid entry" }, { status: 404 });
    }
    const buf = fs.readFileSync(target);
    return new NextResponse(buf, {
      headers: {
        "Content-Type": mimeForExt(path.extname(target)),
        "Cache-Control": "private, max-age=3600",
      },
    });
  }

  const ext = path.extname(resolved).toLowerCase();
  if (ext === ".cbz" || ext === ".zip") {
    const zip = new AdmZip(resolved);
    const images = zip
      .getEntries()
      .filter((e) => !e.isDirectory && IMAGE_EXTS.has(path.extname(e.entryName).toLowerCase()))
      .sort((a, b) => a.entryName.localeCompare(b.entryName, undefined, { numeric: true }));

    const targetEntry = cover
      ? images[0]
      : images.find((e) => e.entryName === entry);

    if (!targetEntry) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }
    const buf = targetEntry.getData();
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": mimeForExt(path.extname(targetEntry.entryName)),
        "Cache-Control": "private, max-age=3600",
      },
    });
  }

  if (stream) {
    const total = stat.size;
    const range = req.headers.get("range");
    const contentType = mimeForExt(ext);

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
        const chunkSize = end - start + 1;
        const fd = fs.openSync(resolved, "r");
        const buf = Buffer.alloc(chunkSize);
        fs.readSync(fd, buf, 0, chunkSize, start);
        fs.closeSync(fd);

        return new NextResponse(new Uint8Array(buf), {
          status: 206,
          headers: {
            "Content-Range": `bytes ${start}-${end}/${total}`,
            "Accept-Ranges": "bytes",
            "Content-Length": String(chunkSize),
            "Content-Type": contentType,
          },
        });
      }
    }

    const buf = fs.readFileSync(resolved);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Length": String(total),
        "Accept-Ranges": "bytes",
        "Content-Type": contentType,
      },
    });
  }

  return NextResponse.json({ error: "Unsupported local request" }, { status: 400 });
}
