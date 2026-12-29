"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import Nav from "@/app/components/Nav";
import { MetaSheetModal } from "@/app/components/MetaSheetModal";
import type {
  AddonManifest,
  CatalogItem,
  StremioMediaType,
} from "@/app/lib/addons/types";

interface SavedSearch {
  id: string;
  label: string;
  query: string;
  media_type: string;
}

function DiscoverContent() {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [addonFilter, setAddonFilter] = useState(
    searchParams.get("addon") || "all"
  );
  const [mediaType, setMediaType] = useState<StremioMediaType | "all">(
    (searchParams.get("type") as StremioMediaType | "all") || "all"
  );

  const [addons, setAddons] = useState<AddonManifest[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [blurCovers, setBlurCovers] = useState(false);
  const [incognito, setIncognito] = useState(false);

  const [activeItem, setActiveItem] = useState<{
    addonId: string;
    id: string;
  } | null>(null);

  const loadMeta = useCallback(async () => {
    const [addonsRes, vaultRes] = await Promise.all([
      fetch("/api/addons").then((r) => r.json()),
      fetch("/api/vault").then((r) => r.json()),
    ]);
    setAddons((addonsRes.addons || []).filter((a: AddonManifest) => a.enabled));
    setSavedSearches(vaultRes.savedSearches || []);
    setBlurCovers(Boolean(vaultRes.settings?.blur_covers));
    setIncognito(Boolean(vaultRes.settings?.incognito));
  }, []);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (addonFilter !== "all") params.set("addon", addonFilter);
      if (mediaType !== "all") params.set("type", mediaType);
      const data = await fetch(`/api/catalog?${params.toString()}`).then((r) =>
        r.json()
      );
      setItems(data.items || []);
    } finally {
      setLoading(false);
    }
  }, [query, addonFilter, mediaType]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  const saveSearch = async () => {
    if (!query.trim()) return;
    await fetch("/api/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "saveSearch",
        search: {
          label: query.trim(),
          query: query.trim(),
          mediaType,
        },
      }),
    });
    loadMeta();
  };

  return (
    <div className="min-h-screen bg-bg text-fg">
      <Nav />

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 md:pb-12">
        <div className="mb-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted">
            Stremio Unified Catalog
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-fg">
            Discover
          </h1>
        </div>

        {/* Continuum Search & Filter Pill Bar */}
        <div className="space-y-3 rounded-3xl border border-line bg-elevated p-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && runSearch()}
                placeholder="Search local files, torrents, anime, and all 92 Yume sources..."
                className="w-full rounded-full bg-sunken/70 py-2 pl-9 pr-4 text-xs text-fg placeholder:text-muted focus:outline-none"
              />
            </div>

            {query.trim() && (
              <button
                onClick={saveSearch}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-3 py-2 text-xs text-fg hover:bg-sunken"
              >
                <Plus className="h-3.5 w-3.5" /> Save
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {/* Addon Segmented Pills (single-row scrollable, never wraps into a giant oval) */}
            <div className="flex items-center gap-1 overflow-x-auto rounded-full bg-sunken p-1 scrollbar-none">
              <button
                onClick={() => setAddonFilter("all")}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  addonFilter === "all"
                    ? "bg-elevated text-fg shadow-sm"
                    : "text-muted hover:text-fg"
                }`}
              >
                All
              </button>
              {addons.map((a) => {
                const shortLabel =
                  a.id === "local"
                    ? "Local"
                    : a.id === "torrent"
                      ? "Torrent"
                      : a.id === "yume"
                        ? "Yume 18+"
                        : a.id === "aniyomi"
                          ? "Aniyomi"
                          : a.name;
                return (
                  <button
                    key={a.id}
                    onClick={() => setAddonFilter(a.id)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      addonFilter === a.id
                        ? "bg-elevated text-fg shadow-sm"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Media Type Pills */}
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "video", label: "Video" },
                  { id: "anime", label: "Anime" },
                  { id: "comic", label: "Comics" },
                  { id: "voice", label: "ASMR" },
                ] as const
              ).map(({ id, label }) => (
                <button
                  key={id}
                  onClick={() => setMediaType(id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    mediaType === id
                      ? "bg-fg text-bg"
                      : "border border-line bg-bg text-muted hover:text-fg"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Saved Search Chips */}
        {savedSearches.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted">Saved:</span>
            {savedSearches.map((s) => (
              <div
                key={s.id}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-elevated px-3 py-1 text-xs"
              >
                <button
                  onClick={() => {
                    setQuery(s.query);
                    setMediaType(s.media_type as StremioMediaType | "all");
                  }}
                  className="text-fg hover:underline"
                >
                  {s.label}
                </button>
                <button
                  onClick={async () => {
                    await fetch("/api/vault", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        action: "deleteSearch",
                        searchId: s.id,
                      }),
                    });
                    loadMeta();
                  }}
                  className="text-muted hover:text-fg"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Results Grid */}
        <div className="mt-6">
          {loading ? (
            <div className="py-16 text-center text-sm text-muted">
              Querying active addons...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line bg-elevated p-12 text-center text-sm text-muted">
              No items found. Try searching a title, or enable more addons in
              Config.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {items.map((item) => (
                <button
                  key={`${item.addonId}-${item.id}`}
                  onClick={() =>
                    setActiveItem({ addonId: item.addonId, id: item.id })
                  }
                  className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-elevated text-left transition hover:border-line-strong hover:shadow-md"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-sunken">
                    {item.cover ? (
                      <img
                        src={item.cover}
                        alt={item.title}
                        className={`h-full w-full object-cover transition duration-300 group-hover:scale-105 ${
                          blurCovers && item.nsfw
                            ? "blur-lg group-hover:blur-none"
                            : ""
                        }`}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs uppercase text-muted">
                        {item.mediaType}
                      </div>
                    )}
                    {item.badge && (
                      <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <div className="p-3">
                    <div className="line-clamp-2 text-xs font-semibold text-fg">
                      {item.title}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                      <span className="truncate">{item.sourceName}</span>
                      <span className="uppercase">{item.mediaType}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>

      {activeItem && (
        <MetaSheetModal
          addonId={activeItem.addonId}
          itemId={activeItem.id}
          blurCovers={blurCovers}
          incognito={incognito}
          onSelectItem={(it) =>
            setActiveItem({ addonId: it.addonId, id: it.id })
          }
          onClose={() => setActiveItem(null)}
        />
      )}
    </div>
  );
}

export default function DiscoverPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-bg p-8 text-center text-sm text-muted">
          Loading Discover...
        </div>
      }
    >
      <DiscoverContent />
    </Suspense>
  );
}
