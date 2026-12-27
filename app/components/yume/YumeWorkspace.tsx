"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookMarked,
  Compass,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Layers,
  Lock,
  Plus,
  Puzzle,
  Search,
  Settings,
  Shield,
  Unlock,
} from "lucide-react";
import { DetailModal } from "./DetailModal";
import { MediaPlayerModal } from "./MediaPlayerModal";
import { ReaderModal, type ReaderMode } from "./ReaderModal";
import type {
  MediaType,
  SourceEntryDetail,
  SourceEntrySummary,
  SourceManifest,
} from "@/app/lib/yume/plugins/types";

type Tab = "feed" | "library" | "sources" | "settings";

interface LibraryRow {
  id: string;
  source_key: string;
  external_id: string;
  title: string;
  media_type: MediaType;
  cover_url: string;
  category_id: string;
  is_hidden: number;
  merged_group_id: string | null;
  last_read_chapter: string | null;
  last_read_page: number;
  last_read_position: number;
}

interface CategoryRow {
  id: string;
  name: string;
  is_hidden: number;
}

interface SavedSearchRow {
  id: string;
  label: string;
  query: string;
  source_key: string;
  media_type: string;
}

interface SourceRow extends SourceManifest {
  enabled: boolean;
}

export function YumeWorkspace() {
  const [tab, setTab] = useState<Tab>("feed");
  const [query, setQuery] = useState("");
  const [mediaFilter, setMediaFilter] = useState<MediaType | "all">("all");
  const [sourceFilter, setSourceFilter] = useState("all");

  const [feedItems, setFeedItems] = useState<SourceEntrySummary[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);

  const [libraryItems, setLibraryItems] = useState<LibraryRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [activeCategory, setActiveCategory] = useState("default");
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultPinPrompt, setVaultPinPrompt] = useState("");
  const [selectedForMerge, setSelectedForMerge] = useState<string[]>([]);

  const [sources, setSources] = useState<SourceRow[]>([]);
  const [savedSearches, setSavedSearches] = useState<SavedSearchRow[]>([]);

  const [blurCovers, setBlurCovers] = useState(false);
  const [incognito, setIncognito] = useState(false);
  const [readerMode, setReaderMode] = useState<ReaderMode>("webtoon");
  const [hasVaultPin, setHasVaultPin] = useState(false);
  const [newVaultPin, setNewVaultPin] = useState("");
  const [localMediaDir, setLocalMediaDir] = useState("");

  const [activeDetail, setActiveDetail] = useState<{
    sourceKey: string;
    externalId: string;
  } | null>(null);

  const [readerState, setReaderState] = useState<{
    sourceKey: string;
    externalId: string;
    title: string;
    chapterId: string;
    chapterTitle: string;
    pages: Array<{ url: string }>;
  } | null>(null);

  const [playerState, setPlayerState] = useState<{
    sourceKey: string;
    externalId: string;
    title: string;
    trackTitle: string;
    streamUrl: string;
    format: "mp4" | "hls" | "audio";
  } | null>(null);

  const loadSettingsAndSources = useCallback(async () => {
    const [setRes, srcRes] = await Promise.all([
      fetch("/api/yume/settings").then((r) => r.json()),
      fetch("/api/yume/sources").then((r) => r.json()),
    ]);
    if (setRes.settings) {
      setBlurCovers(Boolean(setRes.settings.blur_covers));
      setIncognito(Boolean(setRes.settings.incognito));
      setHasVaultPin(Boolean(setRes.settings.has_vault_pin));
      setReaderMode((setRes.settings.reader_mode as ReaderMode) || "webtoon");
      setLocalMediaDir(setRes.settings.local_media_dir || "");
    }
    setSavedSearches(setRes.savedSearches || []);
    setSources(srcRes.sources || []);
  }, []);

  const loadLibrary = useCallback(
    async (unlock = vaultUnlocked, pin = vaultPinPrompt) => {
      const params = new URLSearchParams();
      if (unlock) params.set("includeHidden", "1");
      if (pin) params.set("pin", pin);
      const data = await fetch(`/api/yume/library?${params.toString()}`).then((r) =>
        r.json()
      );
      setCategories(data.categories || []);
      setLibraryItems(data.items || []);
      setVaultUnlocked(Boolean(data.vaultUnlocked));
    },
    [vaultUnlocked, vaultPinPrompt]
  );

  const loadFeed = useCallback(async () => {
    setFeedLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (sourceFilter !== "all") params.set("source", sourceFilter);
      if (mediaFilter !== "all") params.set("type", mediaFilter);
      const data = await fetch(`/api/yume/feed?${params.toString()}`).then((r) =>
        r.json()
      );
      setFeedItems(data.items || []);
    } finally {
      setFeedLoading(false);
    }
  }, [query, sourceFilter, mediaFilter]);

  useEffect(() => {
    loadSettingsAndSources();
    loadLibrary(false, "");
  }, [loadSettingsAndSources, loadLibrary]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handleToggleLibrary = async (
    detail: SourceEntryDetail,
    categoryId: string
  ) => {
    const exists = libraryItems.some(
      (i) => i.source_key === detail.sourceKey && i.external_id === detail.id
    );
    await fetch("/api/yume/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        exists
          ? {
              action: "delete",
              sourceKey: detail.sourceKey,
              externalId: detail.id,
            }
          : {
              action: "upsert",
              sourceKey: detail.sourceKey,
              externalId: detail.id,
              title: detail.title,
              mediaType: detail.mediaType,
              coverUrl: detail.cover,
              author: detail.author,
              description: detail.description,
              tags: detail.tags,
              categoryId,
            }
      ),
    });
    await loadLibrary();
  };

  const handleOpenChapter = async (
    detail: SourceEntryDetail,
    chapterId: string,
    chapterTitle: string
  ) => {
    if (detail.mediaType === "comic") {
      const data = await fetch(
        `/api/yume/chapter?mode=chapter&source=${encodeURIComponent(
          detail.sourceKey
        )}&id=${encodeURIComponent(detail.id)}&chapterId=${encodeURIComponent(
          chapterId
        )}`
      ).then((r) => r.json());
      setReaderState({
        sourceKey: detail.sourceKey,
        externalId: detail.id,
        title: detail.title,
        chapterId,
        chapterTitle,
        pages: data.pages || [],
      });
    } else {
      const data = await fetch(
        `/api/yume/chapter?mode=media&source=${encodeURIComponent(
          detail.sourceKey
        )}&id=${encodeURIComponent(detail.id)}&chapterId=${encodeURIComponent(
          chapterId
        )}`
      ).then((r) => r.json());
      const first = data.streams?.[0];
      if (!first) {
        alert(
          "No playable stream in this demo entry. Drop an MP4/MP3 into data/local-media to play local files."
        );
        return;
      }
      setPlayerState({
        sourceKey: detail.sourceKey,
        externalId: detail.id,
        title: detail.title,
        trackTitle: chapterTitle,
        streamUrl: first.url,
        format: first.format,
      });
    }
  };

  const saveSearchChip = async () => {
    if (!query.trim()) return;
    await fetch("/api/yume/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "saveSearch",
        search: {
          label: query.trim(),
          query: query.trim(),
          sourceKey: sourceFilter,
          mediaType: mediaFilter,
        },
      }),
    });
    loadSettingsAndSources();
  };

  const updateSetting = async (key: string, value: string | boolean) => {
    await fetch("/api/yume/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "updateSettings",
        settings: { [key]: value },
      }),
    });
    await loadSettingsAndSources();
  };

  const handleMergeSelected = async () => {
    if (selectedForMerge.length < 2) return;
    await fetch("/api/yume/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "merge", itemIds: selectedForMerge }),
    });
    setSelectedForMerge([]);
    await loadLibrary();
  };

  const filteredLibrary = libraryItems.filter((item) => {
    if (activeCategory === "default") return true;
    return item.category_id === activeCategory;
  });

  return (
    <div className="min-h-screen bg-bg text-fg">
      {/* Continuum-style Segmented Pill Sub-Toolbar */}
      <div className="border-b border-line bg-bg/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <nav className="flex items-center gap-1 rounded-full bg-sunken p-1">
            {(
              [
                { id: "feed", label: "Feed" },
                { id: "library", label: "Library" },
                { id: "sources", label: "Sources" },
                { id: "settings", label: "Vault" },
              ] as const
            ).map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  tab === id
                    ? "bg-elevated text-fg shadow-sm"
                    : "text-muted hover:text-fg"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => updateSetting("blur_covers", !blurCovers)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                blurCovers
                  ? "bg-fg text-bg shadow-sm"
                  : "border border-line bg-elevated text-muted hover:text-fg"
              }`}
              title="Toggle cover blur"
            >
              {blurCovers ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              Blur
            </button>

            <button
              onClick={() => updateSetting("incognito", !incognito)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                incognito
                  ? "bg-fg text-bg shadow-sm"
                  : "border border-line bg-elevated text-muted hover:text-fg"
              }`}
              title="Incognito mode pauses history & progress writes"
            >
              <Shield className="h-3.5 w-3.5" />
              {incognito ? "Incognito" : "Private Vault"}
            </button>
          </div>
        </div>
      </div>

      {/* Calm Header */}
      <section className="mx-auto max-w-6xl px-4 pt-7 sm:px-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted">
              夢 · Archive
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
              Yume
            </h1>
          </div>
          <p className="max-w-xs text-xs leading-relaxed text-muted">
            Private reader, ASMR, and pluggable archive.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 md:pb-12">
        {/* FEED TAB */}
        {tab === "feed" && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center gap-2 rounded-3xl border border-line bg-elevated p-2 shadow-sm">
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && loadFeed()}
                  placeholder="Search titles, tags, authors..."
                  className="w-full rounded-full bg-sunken/70 py-2 pl-9 pr-4 text-xs text-fg placeholder:text-muted focus:outline-none"
                />
              </div>

              {query.trim() && (
                <button
                  onClick={saveSearchChip}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-3 py-2 text-xs text-fg hover:bg-sunken"
                >
                  <Plus className="h-3.5 w-3.5" /> Save
                </button>
              )}

              <select
                value={mediaFilter}
                onChange={(e) =>
                  setMediaFilter(e.target.value as MediaType | "all")
                }
                className="rounded-full border border-line bg-sunken/70 px-3 py-2 text-xs text-fg"
              >
                <option value="all">All Media</option>
                <option value="comic">Comics / Doujin</option>
                <option value="video">Video / OVA</option>
                <option value="voice">ASMR / Audio</option>
                <option value="novel">Novels</option>
              </select>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="rounded-full border border-line bg-sunken/70 px-3 py-2 text-xs text-fg"
              >
                <option value="all">All Sources</option>
                {sources
                  .filter((s) => s.enabled)
                  .map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>

            {savedSearches.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[#6e675c]">Saved:</span>
                {savedSearches.map((s) => (
                  <div
                    key={s.id}
                    className="inline-flex items-center gap-1 rounded-sm border border-[#dcd2bf] bg-[#f8f4ea] px-2.5 py-1 text-xs"
                  >
                    <button
                      onClick={() => {
                        setQuery(s.query);
                        setSourceFilter(s.source_key);
                        setMediaFilter(s.media_type as MediaType | "all");
                      }}
                      className="text-[#1f1d1a] hover:underline"
                    >
                      {s.label}
                    </button>
                    <button
                      onClick={async () => {
                        await fetch("/api/yume/settings", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "deleteSearch",
                            searchId: s.id,
                          }),
                        });
                        loadSettingsAndSources();
                      }}
                      className="text-[#8a8174] hover:text-[#1f1d1a]"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {feedLoading ? (
              <div className="py-16 text-center text-sm text-[#6e675c]">
                Fetching sources...
              </div>
            ) : feedItems.length === 0 ? (
              <div className="rounded-sm border border-dashed border-[#dcd2bf] bg-[#f8f4ea] p-12 text-center text-sm text-[#6e675c]">
                No entries found. Drop CBZ/MP4/MP3 files into{" "}
                <code className="text-[#1f1d1a]">
                  {localMediaDir || "data/local-media"}
                </code>{" "}
                or enable Showcase source.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {feedItems.map((item) => (
                  <button
                    key={`${item.sourceKey}-${item.id}`}
                    onClick={() =>
                      setActiveDetail({
                        sourceKey: item.sourceKey,
                        externalId: item.id,
                      })
                    }
                    className="group flex flex-col overflow-hidden rounded-sm border border-[#dcd2bf] bg-[#f8f4ea] text-left transition hover:border-[#b8ae9b]"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#e7decb]">
                      {item.cover ? (
                        <img
                          src={item.cover}
                          alt={item.title}
                          className={`h-full w-full object-cover transition duration-300 group-hover:scale-[1.03] ${
                            blurCovers ? "blur-lg group-hover:blur-none" : ""
                          }`}
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs uppercase text-[#6e675c]">
                          {item.mediaType}
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <div className="line-clamp-2 text-sm font-medium text-[#1f1d1a]">
                        {item.title}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#6e675c]">
                        <span className="truncate">{item.author || item.mediaType}</span>
                        <span>{item.sourceKey}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* LIBRARY TAB */}
        {tab === "library" && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setActiveCategory(c.id)}
                    className={`rounded-sm px-3.5 py-1.5 text-xs font-medium transition ${
                      activeCategory === c.id
                        ? "bg-[#23201c] text-[#f5efe2]"
                        : "border border-[#dcd2bf] bg-[#f8f4ea] text-[#6e675c] hover:text-[#1f1d1a]"
                    }`}
                  >
                    {c.is_hidden ? `🔒 ${c.name}` : c.name}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {selectedForMerge.length >= 2 && (
                  <button
                    onClick={handleMergeSelected}
                    className="inline-flex items-center gap-1.5 rounded-sm bg-[#23201c] px-3 py-1.5 text-xs font-medium text-[#f5efe2]"
                  >
                    <Layers className="h-3.5 w-3.5" /> Merge ({selectedForMerge.length})
                  </button>
                )}

                {!vaultUnlocked ? (
                  <div className="flex items-center gap-1.5">
                    {hasVaultPin && (
                      <input
                        type="password"
                        value={vaultPinPrompt}
                        onChange={(e) => setVaultPinPrompt(e.target.value)}
                        placeholder="Vault PIN"
                        className="w-24 rounded-sm border border-[#dcd2bf] bg-[#f8f4ea] px-2.5 py-1 text-xs"
                      />
                    )}
                    <button
                      onClick={() => loadLibrary(true, vaultPinPrompt)}
                      className="inline-flex items-center gap-1 rounded-sm border border-[#dcd2bf] bg-[#f8f4ea] px-3 py-1.5 text-xs font-medium hover:bg-[#e7decb]"
                    >
                      <Unlock className="h-3.5 w-3.5" /> Unlock Vault
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setVaultUnlocked(false);
                      setVaultPinPrompt("");
                      setActiveCategory("default");
                      loadLibrary(false, "");
                    }}
                    className="inline-flex items-center gap-1 rounded-sm bg-[#23201c] px-3 py-1.5 text-xs font-medium text-[#f5efe2]"
                  >
                    <Lock className="h-3.5 w-3.5" /> Lock Vault
                  </button>
                )}
              </div>
            </div>

            {filteredLibrary.length === 0 ? (
              <div className="rounded-sm border border-dashed border-[#dcd2bf] bg-[#f8f4ea] p-12 text-center text-sm text-[#6e675c]">
                No saved entries in this category yet. Open any entry from Feed and click &ldquo;Add to Library&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {filteredLibrary.map((item) => {
                  const isSelected = selectedForMerge.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`group relative flex flex-col overflow-hidden rounded-sm border bg-[#f8f4ea] transition ${
                        isSelected
                          ? "border-[#23201c] ring-2 ring-[#23201c]/30"
                          : "border-[#dcd2bf]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) =>
                          setSelectedForMerge((prev) =>
                            e.target.checked
                              ? [...prev, item.id]
                              : prev.filter((x) => x !== item.id)
                          )
                        }
                        className="absolute right-2 top-2 z-10 h-4 w-4 accent-[#23201c]"
                        title="Select to merge"
                      />
                      <button
                        onClick={() =>
                          setActiveDetail({
                            sourceKey: item.source_key,
                            externalId: item.external_id,
                          })
                        }
                        className="text-left"
                      >
                        <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#e7decb]">
                          {item.cover_url ? (
                            <img
                              src={item.cover_url}
                              alt={item.title}
                              className={`h-full w-full object-cover ${
                                blurCovers ? "blur-lg group-hover:blur-none" : ""
                              }`}
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center text-xs uppercase text-[#6e675c]">
                              {item.media_type}
                            </div>
                          )}
                          {item.merged_group_id && (
                            <span className="absolute left-2 top-2 rounded-sm bg-[#23201c] px-1.5 py-0.5 text-[10px] font-medium text-[#f5efe2]">
                              Merged
                            </span>
                          )}
                          {item.last_read_chapter && (
                            <span className="absolute bottom-2 left-2 rounded-sm bg-[#23201c]/85 px-1.5 py-0.5 text-[10px] text-[#f5efe2]">
                              p.{item.last_read_page + 1}
                            </span>
                          )}
                        </div>
                        <div className="p-3">
                          <div className="line-clamp-2 text-sm font-medium text-[#1f1d1a]">
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-xs text-[#6e675c]">
                            {item.source_key}
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* SOURCES TAB */}
        {tab === "sources" && (
          <section className="space-y-4">
            <div className="rounded-sm border border-[#dcd2bf] bg-[#f8f4ea] p-5 text-sm">
              <p className="font-medium text-[#1f1d1a]">
                Pluggable JS Sources &amp; Local PC Vault
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#6e675c]">
                Drop <code>.cbz</code>, image folders, <code>.mp4</code>, or{" "}
                <code>.mp3</code> files into{" "}
                <code className="text-[#1f1d1a]">
                  {localMediaDir || "data/local-media"}
                </code>
                , or add custom <code>Park.register(&#123;...&#125;)</code> JS
                plugins into <code className="text-[#1f1d1a]">plugins/</code>.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {sources.map((s) => (
                <div
                  key={s.key}
                  className="flex items-start justify-between gap-4 rounded-sm border border-[#dcd2bf] bg-[#f8f4ea] p-5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="font-medium text-[#1f1d1a]">{s.name}</span>
                      <span className="text-xs text-[#6e675c]">v{s.version}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#6e675c]">
                      {s.description}
                    </p>
                    <div className="flex gap-1.5 pt-1">
                      {s.mediaTypes.map((mt) => (
                        <span
                          key={mt}
                          className="rounded-sm border border-[#dcd2bf] bg-[#f2ebdc] px-2 py-0.5 text-[10px] uppercase text-[#6e675c]"
                        >
                          {mt}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await fetch("/api/yume/sources", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          sourceKey: s.key,
                          enabled: !s.enabled,
                        }),
                      });
                      loadSettingsAndSources();
                    }}
                    className={`rounded-sm px-3 py-1.5 text-xs font-medium ${
                      s.enabled
                        ? "bg-[#23201c] text-[#f5efe2]"
                        : "border border-[#dcd2bf] bg-[#f2ebdc] text-[#6e675c]"
                    }`}
                  >
                    {s.enabled ? "Enabled" : "Disabled"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* SETTINGS / VAULT TAB */}
        {tab === "settings" && (
          <section className="mx-auto max-w-2xl space-y-4">
            <div className="space-y-4 rounded-sm border border-[#dcd2bf] bg-[#f8f4ea] p-6">
              <h2 className="text-base font-medium text-[#1f1d1a]">
                Privacy &amp; Vault Controls
              </h2>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Blur Covers</div>
                  <div className="text-xs text-[#6e675c]">
                    Blur thumbnails until hovered
                  </div>
                </div>
                <button
                  onClick={() => updateSetting("blur_covers", !blurCovers)}
                  className="rounded-sm border border-[#dcd2bf] bg-[#f2ebdc] px-3 py-1.5 text-xs font-medium hover:bg-[#e7decb]"
                >
                  {blurCovers ? "On" : "Off"}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Incognito Mode</div>
                  <div className="text-xs text-[#6e675c]">
                    Pause saving reading/playback progress to SQLite
                  </div>
                </div>
                <button
                  onClick={() => updateSetting("incognito", !incognito)}
                  className="rounded-sm border border-[#dcd2bf] bg-[#f2ebdc] px-3 py-1.5 text-xs font-medium hover:bg-[#e7decb]"
                >
                  {incognito ? "On" : "Off"}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Default Reader Mode</div>
                  <div className="text-xs text-[#6e675c]">
                    Webtoon, LTR, RTL, or Double-Page
                  </div>
                </div>
                <select
                  value={readerMode}
                  onChange={(e) => updateSetting("reader_mode", e.target.value)}
                  className="rounded-sm border border-[#dcd2bf] bg-[#f2ebdc] px-2.5 py-1.5 text-xs"
                >
                  <option value="webtoon">Webtoon</option>
                  <option value="ltr">Left to Right</option>
                  <option value="rtl">Right to Left</option>
                  <option value="double">Double Page</option>
                </select>
              </div>

              <div className="border-t border-[#dcd2bf] pt-4">
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <FolderOpen className="h-4 w-4 text-[#6e675c]" />
                  Local Drive / Media Folder (SOYO)
                </div>
                <div className="mt-0.5 text-xs text-[#6e675c]">
                  Point to any local folder or drive (e.g. <code>F:/</code>,{" "}
                  <code>G:/Anime</code>) to stream videos, CBZ, and audio over LAN
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={localMediaDir}
                    onChange={(e) => setLocalMediaDir(e.target.value)}
                    placeholder="e.g. F:/ or data/local-media"
                    className="flex-1 rounded-sm border border-[#dcd2bf] bg-[#f2ebdc] px-3 py-1.5 text-xs"
                  />
                  <button
                    onClick={async () => {
                      await updateSetting("local_media_dir", localMediaDir);
                      await loadFeed();
                    }}
                    className="rounded-sm bg-[#23201c] px-3 py-1.5 text-xs font-medium text-[#f5efe2]"
                  >
                    Save Path
                  </button>
                </div>
              </div>

              <div className="border-t border-[#dcd2bf] pt-4">
                <div className="text-sm font-medium">Hidden Vault PIN</div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="password"
                    value={newVaultPin}
                    onChange={(e) => setNewVaultPin(e.target.value)}
                    placeholder="Enter new PIN (empty to clear)"
                    className="flex-1 rounded-sm border border-[#dcd2bf] bg-[#f2ebdc] px-3 py-1.5 text-xs"
                  />
                  <button
                    onClick={async () => {
                      await updateSetting("vault_pin", newVaultPin);
                      setNewVaultPin("");
                    }}
                    className="rounded-sm bg-[#23201c] px-3 py-1.5 text-xs font-medium text-[#f5efe2]"
                  >
                    Save PIN
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#dcd2bf] pt-4">
                <div>
                  <div className="text-sm font-medium">Backup Library</div>
                  <div className="text-xs text-[#6e675c]">
                    Export library, categories, and saved searches as JSON
                  </div>
                </div>
                <a
                  href="/api/yume/settings?export=1"
                  download="yume-backup.json"
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#dcd2bf] bg-[#f2ebdc] px-3 py-1.5 text-xs font-medium hover:bg-[#e7decb]"
                >
                  <Download className="h-3.5 w-3.5" /> Export JSON
                </a>
              </div>
            </div>
          </section>
        )}
      </main>

      {activeDetail && (
        <DetailModal
          sourceKey={activeDetail.sourceKey}
          externalId={activeDetail.externalId}
          inLibrary={libraryItems.some(
            (i) =>
              i.source_key === activeDetail.sourceKey &&
              i.external_id === activeDetail.externalId
          )}
          blurCovers={blurCovers}
          categories={categories}
          onToggleLibrary={handleToggleLibrary}
          onOpenChapter={handleOpenChapter}
          onSelectSuggestion={(s) =>
            setActiveDetail({ sourceKey: s.sourceKey, externalId: s.id })
          }
          onClose={() => setActiveDetail(null)}
        />
      )}

      {readerState && (
        <ReaderModal
          title={readerState.title}
          chapterTitle={readerState.chapterTitle}
          pages={readerState.pages}
          defaultMode={readerMode}
          onProgress={(page) => {
            if (incognito) return;
            fetch("/api/yume/library", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "progress",
                sourceKey: readerState.sourceKey,
                externalId: readerState.externalId,
                chapterId: readerState.chapterId,
                page,
              }),
            }).catch(() => {});
          }}
          onClose={() => {
            setReaderState(null);
            loadLibrary();
          }}
        />
      )}

      {playerState && (
        <MediaPlayerModal
          title={playerState.title}
          trackTitle={playerState.trackTitle}
          streamUrl={playerState.streamUrl}
          format={playerState.format}
          onProgress={(position) => {
            if (incognito) return;
            fetch("/api/yume/library", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "progress",
                sourceKey: playerState.sourceKey,
                externalId: playerState.externalId,
                position,
              }),
            }).catch(() => {});
          }}
          onClose={() => {
            setPlayerState(null);
            loadLibrary();
          }}
        />
      )}
    </div>
  );
}
