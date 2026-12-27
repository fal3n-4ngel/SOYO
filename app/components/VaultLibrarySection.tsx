"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Layers, Lock, Unlock } from "lucide-react";
import { MetaSheetModal } from "./MetaSheetModal";

interface VaultItem {
  id: string;
  addon_id: string;
  source_key: string;
  external_id: string;
  title: string;
  media_type: string;
  cover_url: string;
  category_id: string;
  is_nsfw: number;
  merged_group_id: string | null;
  last_chapter: string | null;
  last_page: number;
}

interface Category {
  id: string;
  name: string;
  is_hidden: number;
}

export function VaultLibrarySection() {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCategory, setActiveCategory] = useState("default");
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [hasVaultPin, setHasVaultPin] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [blurCovers, setBlurCovers] = useState(false);
  const [incognito, setIncognito] = useState(false);
  const [selectedMerge, setSelectedMerge] = useState<string[]>([]);
  const [activeMeta, setActiveMeta] = useState<{
    addonId: string;
    id: string;
  } | null>(null);

  const load = useCallback(
    async (unlock = vaultUnlocked, pin = pinInput) => {
      const params = new URLSearchParams();
      if (unlock) params.set("includeHidden", "1");
      if (pin) params.set("pin", pin);
      const data = await fetch(`/api/vault?${params.toString()}`).then((r) =>
        r.json()
      );
      setCategories(data.categories || []);
      setItems(data.items || []);
      setVaultUnlocked(Boolean(data.vaultUnlocked));
      setHasVaultPin(Boolean(data.vaultProtected));
      setBlurCovers(Boolean(data.settings?.blur_covers));
      setIncognito(Boolean(data.settings?.incognito));
    },
    [vaultUnlocked, pinInput]
  );

  useEffect(() => {
    load(false, "");
  }, [load]);

  const mergeSelected = async () => {
    if (selectedMerge.length < 2) return;
    await fetch("/api/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "merge", itemIds: selectedMerge }),
    });
    setSelectedMerge([]);
    load();
  };

  if (items.length === 0 && !vaultUnlocked && !hasVaultPin) {
    return null;
  }

  const filtered = items.filter((it) =>
    activeCategory === "default" ? true : it.category_id === activeCategory
  );

  return (
    <section className="mt-10 border-t border-line pt-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold tracking-tight text-fg">
            Saved Addon Library &amp; Vault
          </h2>
          <p className="text-xs text-muted">
            Comics, ASMR, torrents, and private vault items saved across addons
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedMerge.length >= 2 && (
            <button
              onClick={mergeSelected}
              className="inline-flex items-center gap-1.5 rounded-full bg-fg px-3.5 py-1.5 text-xs font-medium text-bg"
            >
              <Layers className="h-3.5 w-3.5" /> Merge ({selectedMerge.length})
            </button>
          )}

          {!vaultUnlocked ? (
            <div className="flex items-center gap-1.5">
              {hasVaultPin && (
                <input
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Vault PIN"
                  className="w-24 rounded-full border border-line bg-elevated px-3 py-1.5 text-xs"
                />
              )}
              <button
                onClick={() => load(true, pinInput)}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-elevated px-3.5 py-1.5 text-xs font-medium text-fg hover:bg-sunken"
              >
                <Unlock className="h-3.5 w-3.5" /> Unlock Vault
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                setVaultUnlocked(false);
                setPinInput("");
                setActiveCategory("default");
                load(false, "");
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-fg px-3.5 py-1.5 text-xs font-medium text-bg"
            >
              <Lock className="h-3.5 w-3.5" /> Lock Vault
            </button>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setActiveCategory(c.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              activeCategory === c.id
                ? "bg-fg text-bg"
                : "border border-line bg-elevated text-muted hover:text-fg"
            }`}
          >
            {c.is_hidden ? `🔒 ${c.name}` : c.name}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line bg-elevated p-8 text-center text-xs text-muted">
          No saved items in this category yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
          {filtered.map((item) => {
            const selected = selectedMerge.includes(item.id);
            return (
              <div
                key={item.id}
                className={`group relative overflow-hidden rounded-2xl border bg-elevated transition ${
                  selected ? "border-fg ring-2 ring-fg/20" : "border-line"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={(e) =>
                    setSelectedMerge((prev) =>
                      e.target.checked
                        ? [...prev, item.id]
                        : prev.filter((x) => x !== item.id)
                    )
                  }
                  className="absolute right-2.5 top-2.5 z-10 h-4 w-4 accent-fg"
                  title="Select to merge"
                />
                <button
                  onClick={() =>
                    setActiveMeta({
                      addonId: item.addon_id,
                      id: item.external_id,
                    })
                  }
                  className="w-full text-left"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-sunken">
                    {item.cover_url ? (
                      <img
                        src={item.cover_url}
                        alt={item.title}
                        className={`h-full w-full object-cover ${
                          blurCovers && item.is_nsfw
                            ? "blur-lg group-hover:blur-none"
                            : ""
                        }`}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs uppercase text-muted">
                        {item.media_type}
                      </div>
                    )}
                    {item.merged_group_id && (
                      <span className="absolute left-2 top-2 rounded-full bg-fg px-2 py-0.5 text-[10px] font-medium text-bg">
                        Merged
                      </span>
                    )}
                    {item.last_chapter && (
                      <span className="absolute bottom-2 left-2 rounded-full bg-black/75 px-2 py-0.5 text-[10px] text-white">
                        p.{item.last_page + 1}
                      </span>
                    )}
                  </div>
                  <div className="p-2.5">
                    <div className="line-clamp-2 text-xs font-semibold text-fg">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted">
                      {item.source_key}
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {activeMeta && (
        <MetaSheetModal
          addonId={activeMeta.addonId}
          itemId={activeMeta.id}
          blurCovers={blurCovers}
          incognito={incognito}
          onSelectItem={(it) =>
            setActiveMeta({ addonId: it.addonId, id: it.id })
          }
          onClose={() => {
            setActiveMeta(null);
            load();
          }}
        />
      )}
    </section>
  );
}
