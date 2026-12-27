"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Play,
  Sparkles,
  Tv,
  X,
} from "lucide-react";
import { extractDominantColor } from "@/app/lib/yume/color-extract";
import type {
  CatalogItem,
  MetaDetail,
  StreamOption,
} from "@/app/lib/addons/types";
import { MediaPlayerModal } from "./yume/MediaPlayerModal";
import { ReaderModal, type ReaderMode } from "./yume/ReaderModal";

interface Category {
  id: string;
  name: string;
  is_hidden: number;
}

interface MetaSheetModalProps {
  addonId: string;
  itemId: string;
  blurCovers?: boolean;
  incognito?: boolean;
  readerMode?: ReaderMode;
  onSelectItem?: (item: CatalogItem) => void;
  onClose: () => void;
}

export function MetaSheetModal({
  addonId,
  itemId,
  blurCovers = false,
  incognito = false,
  readerMode = "webtoon",
  onSelectItem,
  onClose,
}: MetaSheetModalProps) {
  const [meta, setMeta] = useState<MetaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [accent, setAccent] = useState("#111110");

  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCat, setSelectedCat] = useState("default");
  const [inLibrary, setInLibrary] = useState(false);

  const [streams, setStreams] = useState<StreamOption[] | null>(null);
  const [activeEpTitle, setActiveEpTitle] = useState("");
  const [streamsLoading, setStreamsLoading] = useState(false);

  const [readerPages, setReaderPages] = useState<Array<{ url: string }> | null>(
    null
  );
  const [playerStream, setPlayerStream] = useState<StreamOption | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setStreams(null);

    Promise.all([
      fetch(
        `/api/meta?addon=${encodeURIComponent(addonId)}&id=${encodeURIComponent(itemId)}`
      ).then((r) => r.json()),
      fetch("/api/vault").then((r) => r.json()),
    ])
      .then(async ([metaRes, vaultRes]) => {
        if (cancelled) return;
        if (metaRes.error) {
          setError(metaRes.error);
          setLoading(false);
          return;
        }
        const m: MetaDetail = metaRes.meta;
        setMeta(m);
        setCategories(vaultRes.categories || []);
        setSelectedCat(vaultRes.categories?.[0]?.id || "default");
        const saved = (vaultRes.items || []).some(
          (i: { addon_id: string; source_key: string; external_id: string }) =>
            i.addon_id === m.addonId &&
            i.source_key === m.sourceKey &&
            i.external_id === m.id
        );
        setInLibrary(saved);
        setLoading(false);

        if (m.cover) {
          const color = await extractDominantColor(m.cover);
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
  }, [addonId, itemId]);

  const toggleSave = async () => {
    if (!meta) return;
    await fetch("/api/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        inLibrary
          ? {
              action: "delete",
              addonId: meta.addonId,
              sourceKey: meta.sourceKey,
              externalId: meta.id,
            }
          : {
              action: "upsert",
              addonId: meta.addonId,
              sourceKey: meta.sourceKey,
              externalId: meta.id,
              title: meta.title,
              mediaType: meta.mediaType,
              coverUrl: meta.cover,
              author: meta.author,
              description: meta.description,
              tags: meta.tags,
              categoryId: selectedCat,
              isNsfw: Boolean(meta.nsfw),
            }
      ),
    });
    setInLibrary((v) => !v);
  };

  const launchStream = (s: StreamOption) => {
    if (s.kind === "comic" && s.pages) {
      setReaderPages(s.pages);
    } else {
      setPlayerStream(s);
    }
  };

  const openEpisode = async (epId: string, epTitle: string) => {
    if (!meta) return;
    setStreamsLoading(true);
    setActiveEpTitle(epTitle);
    try {
      const data = await fetch(
        `/api/streams?addon=${encodeURIComponent(meta.addonId)}&id=${encodeURIComponent(meta.id)}&episodeId=${encodeURIComponent(epId)}`
      ).then((r) => r.json());

      const list: StreamOption[] = data.streams || [];
      if (list.length === 1) {
        launchStream(list[0]);
      } else {
        setStreams(list);
      }
    } finally {
      setStreamsLoading(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-line bg-elevated text-fg shadow-2xl sm:rounded-3xl"
        >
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
              Loading metadata...
            </div>
          ) : error || !meta ? (
            <div className="p-8 text-center text-sm text-danger">
              {error || "Item not found"}
            </div>
          ) : (
            <div className="overflow-y-auto p-5 sm:p-7">
              <div className="flex flex-col gap-5 sm:flex-row">
                <div className="w-36 shrink-0 self-center sm:w-44 sm:self-start">
                  <div className="aspect-[2/3] overflow-hidden rounded-2xl border border-line bg-sunken shadow-sm">
                    {meta.cover ? (
                      <img
                        src={meta.cover}
                        alt={meta.title}
                        className={`h-full w-full object-cover transition ${
                          blurCovers && meta.nsfw ? "blur-lg hover:blur-none" : ""
                        }`}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs uppercase text-muted">
                        {meta.mediaType}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex-1 space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className="rounded-full px-2.5 py-0.5 font-medium text-white"
                      style={{ backgroundColor: accent }}
                    >
                      {meta.sourceName}
                    </span>
                    <span className="rounded-full bg-sunken px-2.5 py-0.5 uppercase text-muted">
                      {meta.mediaType}
                    </span>
                    {meta.nsfw && (
                      <span className="rounded-full bg-sunken px-2.5 py-0.5 text-muted">
                        18+
                      </span>
                    )}
                  </div>

                  <h2 className="text-xl font-semibold leading-snug tracking-tight sm:text-2xl">
                    {meta.title}
                  </h2>
                  {meta.author && (
                    <p className="text-xs text-muted">By {meta.author}</p>
                  )}
                  {meta.description && (
                    <p className="line-clamp-4 rounded-2xl bg-sunken/70 p-3 text-xs leading-relaxed text-muted">
                      {meta.description}
                    </p>
                  )}

                  {meta.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {meta.tags.slice(0, 12).map((t) => (
                        <span
                          key={t}
                          className="rounded-full border border-line bg-bg px-2.5 py-0.5 text-[11px] text-muted"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {meta.episodes[0] && (
                      <button
                        onClick={() =>
                          openEpisode(meta.episodes[0].id, meta.episodes[0].title)
                        }
                        className="inline-flex items-center gap-2 rounded-full bg-fg px-5 py-2.5 text-xs font-medium text-bg shadow-sm transition hover:opacity-90"
                      >
                        {meta.mediaType === "comic" ? (
                          <BookOpen className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                        {streamsLoading
                          ? "Resolving..."
                          : meta.mediaType === "comic"
                            ? "Read Now"
                            : "Watch / Listen"}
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
                      onClick={toggleSave}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-4 py-2 text-xs font-medium text-fg transition hover:bg-sunken"
                    >
                      {inLibrary ? (
                        <>
                          <BookmarkCheck className="h-3.5 w-3.5 text-success" />
                          In Library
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

              {/* Stremio Stream / Source Picker (when multiple streams exist) */}
              {streams !== null && (
                <div className="mt-6 border-t border-line pt-4">
                  <h3 className="mb-3 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted">
                    <Tv className="h-3.5 w-3.5" />
                    Available Streams · {activeEpTitle}
                  </h3>
                  {streams.length === 0 ? (
                    <div className="rounded-2xl bg-sunken p-4 text-xs text-muted">
                      No playable streams returned by this source.
                    </div>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {streams.map((s, idx) => (
                        <button
                          key={idx}
                          onClick={() => launchStream(s)}
                          className="flex items-center justify-between rounded-2xl border border-line bg-bg px-4 py-3 text-left text-xs transition hover:bg-sunken"
                        >
                          <div>
                            <div className="font-semibold text-fg">{s.label}</div>
                            <div className="text-[11px] text-muted">
                              {s.sourceName} · {s.kind.toUpperCase()}
                            </div>
                          </div>
                          <Play className="h-4 w-4 text-fg" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Episodes / Chapters */}
              <div className="mt-6 border-t border-line pt-4">
                <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-muted">
                  Episodes / Chapters ({meta.episodes.length})
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {meta.episodes.map((ep) => (
                    <button
                      key={ep.id}
                      onClick={() => openEpisode(ep.id, ep.title)}
                      className="flex items-center justify-between rounded-2xl border border-line bg-bg px-4 py-2.5 text-left text-xs transition hover:bg-sunken"
                    >
                      <span className="truncate font-medium text-fg">
                        {ep.title}
                      </span>
                      {ep.date && (
                        <span className="ml-2 shrink-0 text-[11px] text-muted">
                          {ep.date}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Suggestions */}
              {meta.suggestions.length > 0 && (
                <div className="mt-6 border-t border-line pt-4">
                  <h3 className="mb-3 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted">
                    <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} />
                    More Like This
                  </h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {meta.suggestions.map((s) => (
                      <button
                        key={`${s.addonId}-${s.id}`}
                        onClick={() => onSelectItem?.(s)}
                        className="group overflow-hidden rounded-2xl border border-line bg-bg text-left transition hover:border-line-strong"
                      >
                        <div className="aspect-[2/3] overflow-hidden bg-sunken">
                          {s.cover && (
                            <img
                              src={s.cover}
                              alt={s.title}
                              className={`h-full w-full object-cover transition group-hover:scale-105 ${
                                blurCovers && s.nsfw ? "blur-md" : ""
                              }`}
                            />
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

      {readerPages && meta && (
        <ReaderModal
          title={meta.title}
          chapterTitle={activeEpTitle}
          pages={readerPages}
          defaultMode={readerMode}
          onProgress={(page) => {
            if (incognito) return;
            fetch("/api/vault", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "progress",
                addonId: meta.addonId,
                sourceKey: meta.sourceKey,
                externalId: meta.id,
                chapterId: activeEpTitle,
                page,
              }),
            }).catch(() => {});
          }}
          onClose={() => setReaderPages(null)}
        />
      )}

      {playerStream && meta && (
        <MediaPlayerModal
          title={meta.title}
          trackTitle={activeEpTitle || playerStream.label}
          streamUrl={playerStream.url}
          format={
            playerStream.kind === "audio"
              ? "audio"
              : playerStream.kind === "hls"
                ? "hls"
                : "mp4"
          }
          onProgress={(position) => {
            if (incognito) return;
            fetch("/api/vault", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "progress",
                addonId: meta.addonId,
                sourceKey: meta.sourceKey,
                externalId: meta.id,
                position,
              }),
            }).catch(() => {});
          }}
          onClose={() => setPlayerStream(null)}
        />
      )}
    </>
  );
}
