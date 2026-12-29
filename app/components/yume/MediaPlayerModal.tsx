"use client";

import React, { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Headphones, Loader2, RotateCcw, RotateCw, Video, X } from "lucide-react";

interface MediaPlayerModalProps {
  title: string;
  trackTitle: string;
  streamUrl: string;
  format: "mp4" | "hls" | "audio";
  initialPosition?: number;
  onProgress?: (seconds: number) => void;
  onClose: () => void;
}

export function MediaPlayerModal({
  title,
  trackTitle,
  streamUrl,
  format,
  initialPosition = 0,
  onProgress,
  onClose,
}: MediaPlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [rate, setRate] = useState(1);
  const [buffering, setBuffering] = useState(true);
  const [streamError, setStreamError] = useState("");

  useEffect(() => {
    if (format === "audio") return;
    const video = videoRef.current;
    if (!video) return;

    let hls: Hls | null = null;
    if (format === "hls" && Hls.isSupported()) {
      hls = new Hls();
      hls.loadSource(streamUrl);
      hls.attachMedia(video);
    } else {
      video.src = streamUrl;
    }

    if (initialPosition > 0) {
      video.currentTime = initialPosition;
    }

    return () => {
      hls?.destroy();
    };
  }, [streamUrl, format, initialPosition]);

  useEffect(() => {
    const el = format === "audio" ? audioRef.current : videoRef.current;
    if (!el) return;
    el.playbackRate = rate;
  }, [rate, format]);

  const skip = (delta: number) => {
    const el = format === "audio" ? audioRef.current : videoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, el.currentTime + delta);
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-zinc-950/95 text-zinc-100 backdrop-blur-xl">
      <header className="flex items-center justify-between px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10">
            {format === "audio" ? (
              <Headphones className="h-4 w-4 text-emerald-300" />
            ) : (
              <Video className="h-4 w-4 text-zinc-200" />
            )}
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-white">
              {title}
            </div>
            <div className="truncate text-[11px] text-zinc-400">
              {trackTitle}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => skip(-10)}
            className="rounded-full bg-white/10 p-2 text-zinc-200 transition hover:bg-white/20"
            title="Back 10s"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => skip(10)}
            className="rounded-full bg-white/10 p-2 text-zinc-200 transition hover:bg-white/20"
            title="Forward 10s"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <select
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="rounded-full bg-white/10 px-3 py-1.5 text-xs text-zinc-100"
          >
            {[0.75, 1, 1.25, 1.5, 2].map((r) => (
              <option key={r} value={r} className="bg-zinc-900">
                {r}x
              </option>
            ))}
          </select>
          <button
            onClick={onClose}
            className="ml-1 rounded-full bg-white/10 p-2 text-zinc-200 transition hover:bg-white/20"
            aria-label="Close player"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex flex-1 items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {format === "audio" ? (
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-900/90 p-7 text-center shadow-2xl">
            <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-white/5">
              <Headphones className="h-10 w-10 text-emerald-300" />
            </div>
            <h3 className="mb-1 line-clamp-2 text-base font-semibold text-white">
              {title}
            </h3>
            <p className="mb-6 truncate text-xs text-zinc-400">{trackTitle}</p>
            <audio
              ref={audioRef}
              src={streamUrl}
              controls
              autoPlay
              onTimeUpdate={(e) =>
                onProgress?.(Math.floor(e.currentTarget.currentTime))
              }
              className="w-full"
            />
          </div>
        ) : (
          <div className="relative flex w-full max-w-5xl items-center justify-center">
            {buffering && !streamError && (
              <div className="pointer-events-none absolute z-10 flex items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-xs text-zinc-200 backdrop-blur">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Connecting to stream / peers...
              </div>
            )}
            {streamError && (
              <div className="rounded-2xl border border-red-500/30 bg-red-950/60 px-5 py-4 text-center text-xs text-red-200">
                {streamError}
              </div>
            )}
            <video
              ref={videoRef}
              controls
              autoPlay
              onLoadStart={() => {
                setBuffering(true);
                setStreamError("");
              }}
              onCanPlay={() => setBuffering(false)}
              onWaiting={() => setBuffering(true)}
              onPlaying={() => setBuffering(false)}
              onError={() => {
                setBuffering(false);
                setStreamError("Stream failed to load or codec unsupported in browser. Try another stream source.");
              }}
              onTimeUpdate={(e) =>
                onProgress?.(Math.floor(e.currentTarget.currentTime))
              }
              className={`max-h-[82vh] w-full rounded-2xl bg-black shadow-2xl ${streamError ? "hidden" : ""}`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
