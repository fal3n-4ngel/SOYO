"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Compass, Library, Play, Search } from "lucide-react";
import Nav from "./Nav";
import PinModal from "./PinModal";
import ConnectPanel from "./ConnectPanel";
import MediaRail from "./MediaRail";
import { MetaSheetModal } from "./MetaSheetModal";
import type { MoviesResponse } from "@/app/lib/types";
import type { CatalogItem, CatalogRow } from "@/app/lib/addons/types";

export default function MovieList() {
  const router = useRouter();
  const [data, setData] = useState<MoviesResponse | null>(null);
  const [catalogRows, setCatalogRows] = useState<CatalogRow[]>([]);
  const [blurCovers, setBlurCovers] = useState(false);
  const [incognito, setIncognito] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [activeItem, setActiveItem] = useState<{
    addonId: string;
    id: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const [moviesRes, boardRes, vaultRes] = await Promise.all([
        fetch("/api/movies"),
        fetch("/api/catalog?mode=board"),
        fetch("/api/vault"),
      ]);
      if (moviesRes.ok) setData(await moviesRes.json());
      if (boardRes.ok) {
        const b = await boardRes.json();
        setCatalogRows(b.rows || []);
      }
      if (vaultRes.ok) {
        const v = await vaultRes.json();
        setBlurCovers(Boolean(v.settings?.blur_covers));
        setIncognito(Boolean(v.settings?.incognito));
      }
    } catch {
      // Degrades gracefully
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const lock = async () => {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lock" }),
    });
    load();
  };

  const movies = useMemo(() => data?.movies ?? [], [data]);
  const continueWatching = data?.continueWatching ?? [];
  const resumeTarget = continueWatching[0] ?? movies[0];

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    router.push(q ? `/discover?q=${encodeURIComponent(q)}` : "/discover");
  };

  return (
    <div className="flex min-h-screen flex-col bg-bg text-fg">
      <Nav
        isUnlocked={data?.isUnlocked}
        hasPin={data?.hasPin}
        onUnlock={() => setShowPin(true)}
        onLock={lock}
      />

      <PinModal
        open={showPin}
        onClose={() => setShowPin(false)}
        onUnlocked={load}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-7 sm:px-6 md:py-10">
        {/* Continuum-calm Board Header + Global Search */}
        <section className="rounded-3xl border border-line bg-elevated p-5 shadow-sm sm:p-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.2em] text-muted">
                Board · 夢
              </p>
              <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                SOYO
              </h1>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">
                Local drives, torrents, and pluggable archives — unified on your
                network.
              </p>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <Link href="/discover" className="btn btn-accent shrink-0">
                <Compass className="h-3.5 w-3.5" />
                Discover
              </Link>
              <Link href="/browse" className="btn btn-ghost shrink-0">
                <Library className="h-3.5 w-3.5" />
                Library ({movies.length})
              </Link>
              {resumeTarget && (
                <Link
                  href={`/stream/${encodeURIComponent(resumeTarget.name)}`}
                  className="btn btn-ghost shrink-0"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {continueWatching[0] ? "Resume" : "Play"}
                </Link>
              )}
            </div>
          </div>

          {/* Global Stremio Search */}
          <form onSubmit={handleQuickSearch} className="mt-4 flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-muted" />
              <input
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search movies, anime, comics, ASMR..."
                className="w-full rounded-full bg-sunken/80 py-2.5 pl-10 pr-4 text-xs text-fg placeholder:text-muted focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="shrink-0 rounded-full bg-fg px-5 py-2.5 text-xs font-medium text-bg transition hover:opacity-90"
            >
              Search
            </button>
          </form>
        </section>

        {/* Continue Watching Rail */}
        {continueWatching.length > 0 && (
          <section className="mt-8">
            <MediaRail title="Continue Watching" movies={continueWatching} />
          </section>
        )}

        {/* Stremio Addon Catalog Rows */}
        {catalogRows.map((row) => {
          const isLandscape = row.addonId === "local";
          return (
            <section key={row.id} className="mt-8">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold tracking-tight text-fg">
                  {row.title}
                </h2>
                <Link
                  href={`/discover?addon=${encodeURIComponent(row.addonId)}`}
                  className="text-xs font-medium text-muted hover:text-fg"
                >
                  See all →
                </Link>
              </div>
              <div
                className={
                  isLandscape
                    ? "grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4"
                    : "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6"
                }
              >
                {row.items.slice(0, isLandscape ? 4 : 6).map((item: CatalogItem) => (
                  <button
                    key={`${item.addonId}-${item.id}`}
                    onClick={() =>
                      setActiveItem({ addonId: item.addonId, id: item.id })
                    }
                    className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-elevated text-left transition hover:border-line-strong hover:shadow-md"
                  >
                    <div
                      className={`relative w-full overflow-hidden bg-sunken ${
                        isLandscape ? "aspect-video" : "aspect-[2/3]"
                      }`}
                    >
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
                        <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <div className="line-clamp-1 text-xs font-semibold text-fg">
                        {item.title}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-muted">
                        {item.sourceName}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          );
        })}

        {/* Connect Other Devices (QR / LAN URL) */}
        <section className="mt-10 border-t border-line pt-8">
          <div className="max-w-sm">
            <ConnectPanel compact />
          </div>
        </section>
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
