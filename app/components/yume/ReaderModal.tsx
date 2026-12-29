"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Pause,
  Play,
  ScrollText,
  X,
} from "lucide-react";

export type ReaderMode = "webtoon" | "ltr" | "rtl" | "double";

interface ReaderModalProps {
  title: string;
  chapterTitle: string;
  pages: Array<{ url: string }>;
  initialPage?: number;
  defaultMode?: ReaderMode;
  accentColor?: string;
  onProgress?: (page: number) => void;
  onClose: () => void;
}

export function ReaderModal({
  title,
  chapterTitle,
  pages,
  initialPage = 0,
  defaultMode = "webtoon",
  accentColor = "#ffffff",
  onProgress,
  onClose,
}: ReaderModalProps) {
  const [mode, setMode] = useState<ReaderMode>(defaultMode);
  const [currentPage, setCurrentPage] = useState(
    Math.min(Math.max(0, initialPage), Math.max(0, pages.length - 1))
  );
  const [autoScroll, setAutoScroll] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onProgress?.(currentPage);
  }, [currentPage, onProgress]);

  useEffect(() => {
    for (let i = 1; i <= 3; i++) {
      const next = pages[currentPage + i];
      if (next) {
        const img = new Image();
        img.src = next.url;
      }
    }
  }, [currentPage, pages]);

  useEffect(() => {
    if (!autoScroll || mode !== "webtoon") return;
    const timer = setInterval(() => {
      scrollContainerRef.current?.scrollBy({ top: 2, behavior: "auto" });
    }, 16);
    return () => clearInterval(timer);
  }, [autoScroll, mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (mode === "webtoon") return;
      const step = mode === "double" ? 2 : 1;
      if (e.key === "ArrowRight") {
        setCurrentPage((p) =>
          mode === "rtl"
            ? Math.max(0, p - step)
            : Math.min(pages.length - 1, p + step)
        );
      } else if (e.key === "ArrowLeft") {
        setCurrentPage((p) =>
          mode === "rtl"
            ? Math.min(pages.length - 1, p + step)
            : Math.max(0, p - step)
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, pages.length, onClose]);

  const step = mode === "double" ? 2 : 1;
  const goNext = () =>
    setCurrentPage((p) => Math.min(pages.length - 1, p + step));
  const goPrev = () => setCurrentPage((p) => Math.max(0, p - step));

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#0a0a0b] text-zinc-100 select-none">
      {/* Floating Top Pill Header (tap page to toggle HUD) */}
      <header
        className={`fixed inset-x-0 top-0 z-20 flex justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))] transition-all duration-200 ${
          hudVisible
            ? "translate-y-0 opacity-100"
            : "-translate-y-4 pointer-events-none opacity-0"
        }`}
      >
        <div className="flex w-full max-w-3xl items-center justify-between gap-3 rounded-full border border-white/10 bg-zinc-900/90 px-4 py-2 shadow-2xl backdrop-blur-xl">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-white">{title}</div>
            <div className="truncate text-[11px] text-zinc-400">
              {chapterTitle} · {currentPage + 1} / {pages.length}
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-full bg-white/10 p-1.5 text-zinc-200 transition hover:bg-white/20"
            aria-label="Close reader"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Reader Viewport */}
      {mode === "webtoon" ? (
        <div
          ref={scrollContainerRef}
          onClick={() => setHudVisible((v) => !v)}
          className="flex-1 overflow-y-auto bg-black"
        >
          <div className="mx-auto flex max-w-3xl flex-col items-center">
            {pages.map((p, idx) => (
              <img
                key={idx}
                src={p.url}
                alt={`Page ${idx + 1}`}
                loading="lazy"
                onMouseEnter={() => setCurrentPage(idx)}
                className="w-full object-contain"
              />
            ))}
          </div>
        </div>
      ) : (
        <div
          onClick={() => setHudVisible((v) => !v)}
          className="relative flex flex-1 items-center justify-center overflow-hidden bg-black p-2"
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              mode === "rtl" ? goNext() : goPrev();
            }}
            className="absolute left-3 z-10 rounded-full border border-white/10 bg-zinc-900/70 p-3 text-white backdrop-blur transition hover:bg-zinc-800"
            aria-label="Previous"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex h-full max-w-6xl items-center justify-center gap-2">
            {mode === "double" ? (
              <>
                {pages[currentPage] && (
                  <img
                    src={pages[currentPage].url}
                    alt={`Page ${currentPage + 1}`}
                    className="max-h-full max-w-[49%] object-contain"
                  />
                )}
                {pages[currentPage + 1] && (
                  <img
                    src={pages[currentPage + 1].url}
                    alt={`Page ${currentPage + 2}`}
                    className="max-h-full max-w-[49%] object-contain"
                  />
                )}
              </>
            ) : (
              pages[currentPage] && (
                <img
                  src={pages[currentPage].url}
                  alt={`Page ${currentPage + 1}`}
                  className="max-h-full max-w-full object-contain"
                />
              )
            )}
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              mode === "rtl" ? goPrev() : goNext();
            }}
            className="absolute right-3 z-10 rounded-full border border-white/10 bg-zinc-900/70 p-3 text-white backdrop-blur transition hover:bg-zinc-800"
            aria-label="Next"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Floating Bottom Pill Dock */}
      <footer
        className={`fixed inset-x-0 bottom-0 z-20 flex justify-center p-3 pb-[max(1rem,env(safe-area-inset-bottom))] transition-all duration-200 ${
          hudVisible
            ? "translate-y-0 opacity-100"
            : "translate-y-4 pointer-events-none opacity-0"
        }`}
      >
        <div className="flex w-full max-w-2xl flex-col gap-2.5 rounded-3xl border border-white/10 bg-zinc-900/90 px-4 py-3 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <span className="w-6 text-right text-[11px] tabular-nums text-zinc-400">
              {currentPage + 1}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, pages.length - 1)}
              value={currentPage}
              onChange={(e) => setCurrentPage(Number(e.target.value))}
              className="h-1 flex-1 cursor-pointer accent-white"
              style={{ accentColor }}
            />
            <span className="w-6 text-[11px] tabular-nums text-zinc-400">
              {pages.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {(["webtoon", "ltr", "rtl", "double"] as ReaderMode[]).map((m) => (
              <button
                key={m}
                onClick={() => {
                  setMode(m);
                  setAutoScroll(false);
                }}
                className={`rounded-full px-3 py-1 text-[11px] font-medium uppercase transition ${
                  mode === m
                    ? "bg-white text-zinc-950"
                    : "bg-white/10 text-zinc-300 hover:bg-white/20"
                }`}
              >
                {m === "webtoon" ? (
                  <span className="inline-flex items-center gap-1">
                    <ScrollText className="h-3 w-3" /> Webtoon
                  </span>
                ) : m === "double" ? (
                  <span className="inline-flex items-center gap-1">
                    <Columns2 className="h-3 w-3" /> 2-Page
                  </span>
                ) : (
                  m
                )}
              </button>
            ))}

            {mode === "webtoon" && (
              <button
                onClick={() => setAutoScroll((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  autoScroll
                    ? "bg-white text-zinc-950"
                    : "bg-white/10 text-zinc-300 hover:bg-white/20"
                }`}
              >
                {autoScroll ? (
                  <Pause className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
                Auto
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
