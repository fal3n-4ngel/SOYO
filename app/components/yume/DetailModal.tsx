"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import { extractDominantColor } from "@/app/lib/yume/color-extract";
import type {
  SourceEntryDetail,
  SourceEntrySummary,
} from "@/app/lib/yume/plugins/types";

interface Category {
  id: string;
  name: string;
  is_hidden: number;
}

interface DetailModalProps {
  sourceKey: string;
  externalId: string;
  inLibrary: boolean;
  blurCovers: boolean;
  categories: Category[];
  onToggleLibrary: (detail: SourceEntryDetail, categoryId: string) => Promise<void>;
  onOpenChapter: (detail: SourceEntryDetail, chapterId: string, chapterTitle: string) => void;
  onSelectSuggestion: (item: SourceEntrySummary) => void;
  onClose: () => void;
}

export function DetailModal({
  sourceKey,
  externalId,
  inLibrary,
  blurCovers,
  categories,
  onToggleLibrary,
  onOpenChapter,
  onSelectSuggestion,
  onClose,
}: DetailModalProps) {
  const [detail, setDetail] = useState<SourceEntryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [accent, setAccent] = useState("#111110");
  const [selectedCat, setSelectedCat] = useState(categories[0]?.id || "default");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    fetch(
      `/api/yume/detail?source=${encodeURIComponent(sourceKey)}&id=${encodeURIComponent(externalId)}`
    )
      .then((r) => r.json())
      .then(async (data) => {
        if (cancelled) return;
        if (data.error) {
          setError(data.error);
          setLoading(false);
          return;
        }
        const d: SourceEntryDetail = data.detail;
        setDetail(d);
        setLoading(false);
        if (d.cover) {
          const color = await extractDominantColor(d.cover);
          if (!cancelled) setAccent(color);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(String(err));
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sourceKey, externalId]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-line bg-elevated text-fg shadow-2xl sm:rounded-3xl"
      >
        {/* Continuum mobile sheet drag handle */}
        <div className="flex justify-center pt-3 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-fg/15" />
        </div>

        <button
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-full bg-sunken p-2 text-muted transition hover:text-fg"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        {loading ? (
          <div className="flex h-64 items-center justify-center text-sm text-muted">
            Loading entry details...
          </div>
        ) : error || !detail ? (
          <div className="p-8 text-center text-sm text-danger">
            {error || "Entry not found"}
          </div>
        ) : (
          <div className="overflow-y-auto p-5 sm:p-7">
            <div className="flex flex-col gap-5 sm:flex-row">
              {/* Cover */}
              <div className="w-36 shrink-0 self-center sm:w-44 sm:self-start">
                <div className="aspect-[2/3] overflow-hidden rounded-2xl border border-line bg-sunken shadow-sm">
                  {detail.cover ? (
                    <img
                      src={detail.cover}
                      alt={detail.title}
                      className={`h-full w-full object-cover transition ${
                        blurCovers ? "blur-lg hover:blur-none" : ""
                      }`}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs uppercase text-muted">
                      {detail.mediaType}
                    </div>
                  )}
                </div>
              </div>

              {/* Metadata */}
              <div className="flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className="rounded-full px-2.5 py-0.5 font-medium text-white"
                    style={{ backgroundColor: accent }}
                  >
                    {detail.sourceKey}
                  </span>
                  <span className="rounded-full bg-sunken px-2.5 py-0.5 uppercase text-muted">
                    {detail.mediaType}
                  </span>
                  {detail.status && (
                    <span className="rounded-full bg-sunken px-2.5 py-0.5 text-muted">
                      {detail.status}
                    </span>
                  )}
                </div>

                <h2 className="text-xl font-semibold leading-snug tracking-tight sm:text-2xl">
                  {detail.title}
                </h2>
                {detail.author && (
                  <p className="text-xs text-muted">By {detail.author}</p>
                )}
                {detail.description && (
                  <p className="line-clamp-4 rounded-2xl bg-sunken/70 p-3 text-xs leading-relaxed text-muted">
                    {detail.description}
                  </p>
                )}

                {detail.tags && detail.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {detail.tags.slice(0, 14).map((t) => (
                      <span
                        key={t}
                        className="rounded-full border border-line bg-bg px-2.5 py-0.5 text-[11px] text-muted"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}

                {/* Continuum-style pill actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {detail.chapters[0] && (
                    <button
                      onClick={() =>
                        onOpenChapter(
                          detail,
                          detail.chapters[0].id,
                          detail.chapters[0].title
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-full bg-fg px-5 py-2.5 text-xs font-medium text-bg shadow-sm transition hover:opacity-90"
                    >
                      {detail.mediaType === "comic" ? (
                        <BookOpen className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      {detail.mediaType === "comic" ? "Read Now" : "Play Now"}
                    </button>
                  )}

                  <select
                    value={selectedCat}
                    onChange={(e) => setSelectedCat(e.target.value)}
                    className="rounded-full border border-line bg-sunken px-3 py-2 text-xs text-fg"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.is_hidden ? `🔒 ${c.name}` : c.name}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={() => onToggleLibrary(detail, selectedCat)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-4 py-2 text-xs font-medium text-fg transition hover:bg-sunken"
                  >
                    {inLibrary ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5 text-success" />
                        Saved
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" />
                        Save
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Chapters / Tracks */}
            <div className="mt-6 border-t border-line pt-4">
              <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-muted">
                Chapters / Tracks ({detail.chapters.length})
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {detail.chapters.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => onOpenChapter(detail, ch.id, ch.title)}
                    className="flex items-center justify-between rounded-2xl border border-line bg-bg px-4 py-2.5 text-left text-xs transition hover:bg-sunken"
                  >
                    <span className="truncate font-medium text-fg">
                      {ch.title}
                    </span>
                    {ch.date && (
                      <span className="ml-2 shrink-0 text-[11px] text-muted">
                        {ch.date}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Suggestions */}
            {detail.suggestions && detail.suggestions.length > 0 && (
              <div className="mt-6 border-t border-line pt-4">
                <h3 className="mb-3 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted">
                  <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} />
                  Suggestions
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {detail.suggestions.map((s) => (
                    <button
                      key={`${s.sourceKey}-${s.id}`}
                      onClick={() => onSelectSuggestion(s)}
                      className="group overflow-hidden rounded-2xl border border-line bg-bg text-left transition hover:border-line-strong"
                    >
                      <div className="aspect-[2/3] overflow-hidden bg-sunken">
                        {s.cover ? (
                          <img
                            src={s.cover}
                            alt={s.title}
                            className={`h-full w-full object-cover transition group-hover:scale-105 ${
                              blurCovers ? "blur-md" : ""
                            }`}
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-muted">
                            {s.mediaType}
                          </div>
                        )}
                      </div>
                      <div className="p-2.5">
                        <div className="truncate text-xs font-medium text-fg">
                          {s.title}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
