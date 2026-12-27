"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Eye, EyeOff, Lock, Puzzle, Search, Shield } from "lucide-react";
import { Switch } from "@/app/components/ui/switch";
import type { AddonManifest } from "@/app/lib/addons/types";

interface YumeSourceItem {
  key: string;
  name: string;
  mediaType: string;
  searchEnabled: boolean;
  feedEnabled: boolean;
}

export function AddonsPanel() {
  const [addons, setAddons] = useState<AddonManifest[]>([]);
  const [yumeSources, setYumeSources] = useState<YumeSourceItem[]>([]);
  const [showSources, setShowSources] = useState(false);
  const [sourceQuery, setSourceQuery] = useState("");

  const [blurCovers, setBlurCovers] = useState(false);
  const [incognito, setIncognito] = useState(false);
  const [readerMode, setReaderMode] = useState("webtoon");
  const [vaultPin, setVaultPin] = useState("");
  const [hasVaultPin, setHasVaultPin] = useState(false);

  const load = useCallback(async () => {
    const [addonsRes, vaultRes] = await Promise.all([
      fetch("/api/addons").then((r) => r.json()),
      fetch("/api/vault").then((r) => r.json()),
    ]);
    setAddons(addonsRes.addons || []);
    setYumeSources(addonsRes.yumeSources || []);
    if (vaultRes.settings) {
      setBlurCovers(Boolean(vaultRes.settings.blur_covers));
      setIncognito(Boolean(vaultRes.settings.incognito));
      setReaderMode(vaultRes.settings.reader_mode || "webtoon");
      setHasVaultPin(Boolean(vaultRes.settings.has_vault_pin));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleAddon = async (addonId: string, enabled: boolean) => {
    setAddons((prev) =>
      prev.map((a) => (a.id === addonId ? { ...a, enabled } : a))
    );
    await fetch("/api/addons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggleAddon", addonId, enabled }),
    });
  };

  const toggleYumeSource = async (
    sourceKey: string,
    patch: { searchEnabled?: boolean; feedEnabled?: boolean }
  ) => {
    setYumeSources((prev) =>
      prev.map((s) => (s.key === sourceKey ? { ...s, ...patch } : s))
    );
    await fetch("/api/addons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggleYumeSource",
        sourceKey,
        ...patch,
      }),
    });
  };

  const updateVaultSetting = async (key: string, value: string | boolean) => {
    await fetch("/api/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "updateSettings",
        settings: { [key]: value },
      }),
    });
    await load();
  };

  const yumeEnabled = addons.find((a) => a.id === "yume")?.enabled ?? false;
  const filteredSources = yumeSources.filter(
    (s) =>
      !sourceQuery.trim() ||
      s.name.toLowerCase().includes(sourceQuery.toLowerCase()) ||
      s.key.toLowerCase().includes(sourceQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Stremio-style Addons List */}
      <section className="surface p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold tracking-tight text-fg">
              Installed Addons
            </h2>
            <p className="mt-1 text-xs text-muted">
              Toggle addons on or off to control what appears on your Board,
              Discover search, and Library.
            </p>
          </div>
          <Puzzle className="h-5 w-5 text-muted" />
        </div>

        <div className="mt-5 grid gap-3">
          {addons.map((a) => (
            <div
              key={a.id}
              className="flex items-start justify-between gap-4 rounded-2xl border border-line bg-bg p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-fg">{a.name}</span>
                  <span className="rounded-full bg-sunken px-2 py-0.5 text-[10px] text-muted">
                    v{a.version}
                  </span>
                  {a.nsfw && (
                    <span className="rounded-full bg-sunken px-2 py-0.5 text-[10px] font-medium text-muted">
                      18+
                    </span>
                  )}
                  {a.comingSoon && (
                    <span className="rounded-full bg-sunken px-2 py-0.5 text-[10px] text-muted">
                      Coming Soon
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-muted">
                  {a.description}
                </p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {a.mediaTypes.map((mt) => (
                    <span
                      key={mt}
                      className="rounded-full border border-line bg-elevated px-2 py-0.5 text-[10px] uppercase text-muted"
                    >
                      {mt}
                    </span>
                  ))}
                </div>
              </div>

              <Switch
                checked={a.enabled}
                onCheckedChange={(val) => toggleAddon(a.id, val)}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Yume 92 Sources Sub-manager */}
      {yumeEnabled && (
        <section className="surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight text-fg">
                Yume Sources ({yumeSources.length})
              </h2>
              <p className="mt-1 text-xs text-muted">
                All sources are enabled for global Search by default. Pin
                favorites to also show them on your Board Feed.
              </p>
            </div>
            <button
              onClick={() => setShowSources((v) => !v)}
              className="rounded-full border border-line bg-bg px-4 py-1.5 text-xs font-medium text-fg hover:bg-sunken"
            >
              {showSources ? "Hide Sources" : "Configure Sources"}
            </button>
          </div>

          {showSources && (
            <div className="mt-4 space-y-3">
              <div className="relative">
                <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-muted" />
                <input
                  value={sourceQuery}
                  onChange={(e) => setSourceQuery(e.target.value)}
                  placeholder="Filter 92 sources..."
                  className="w-full rounded-full border border-line bg-bg py-2 pl-9 pr-4 text-xs text-fg"
                />
              </div>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {filteredSources.map((s) => (
                  <div
                    key={s.key}
                    className="flex items-center justify-between rounded-2xl border border-line bg-bg px-4 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-medium text-fg">{s.name}</span>
                      <span className="ml-2 uppercase text-[10px] text-muted">
                        {s.mediaType}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          toggleYumeSource(s.key, {
                            feedEnabled: !s.feedEnabled,
                          })
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                          s.feedEnabled
                            ? "bg-fg text-bg"
                            : "bg-sunken text-muted"
                        }`}
                      >
                        Feed {s.feedEnabled ? "On" : "Off"}
                      </button>
                      <button
                        onClick={() =>
                          toggleYumeSource(s.key, {
                            searchEnabled: !s.searchEnabled,
                          })
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                          s.searchEnabled
                            ? "bg-fg text-bg"
                            : "bg-sunken text-muted"
                        }`}
                      >
                        Search {s.searchEnabled ? "On" : "Off"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Privacy, Vault & Reader Preferences */}
      <section className="surface p-6 space-y-4">
        <h2 className="text-base font-bold tracking-tight text-fg">
          Privacy, Vault &amp; Reader
        </h2>

        <div className="flex items-center justify-between py-1">
          <div className="flex items-center gap-2.5">
            {blurCovers ? (
              <EyeOff className="h-4 w-4 text-muted" />
            ) : (
              <Eye className="h-4 w-4 text-muted" />
            )}
            <div>
              <div className="text-sm font-medium text-fg">Blur 18+ Covers</div>
              <div className="text-xs text-muted">
                Blur NSFW covers until hovered
              </div>
            </div>
          </div>
          <Switch
            checked={blurCovers}
            onCheckedChange={(v) => updateVaultSetting("blur_covers", v)}
          />
        </div>

        <div className="flex items-center justify-between py-1">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-muted" />
            <div>
              <div className="text-sm font-medium text-fg">Incognito Mode</div>
              <div className="text-xs text-muted">
                Pause saving reading &amp; playback history
              </div>
            </div>
          </div>
          <Switch
            checked={incognito}
            onCheckedChange={(v) => updateVaultSetting("incognito", v)}
          />
        </div>

        <div className="flex items-center justify-between py-1">
          <div>
            <div className="text-sm font-medium text-fg">
              Default Comic Reader Mode
            </div>
            <div className="text-xs text-muted">
              Webtoon, LTR, RTL, or 2-Page
            </div>
          </div>
          <select
            value={readerMode}
            onChange={(e) => updateVaultSetting("reader_mode", e.target.value)}
            className="rounded-full border border-line bg-bg px-3 py-1.5 text-xs text-fg"
          >
            <option value="webtoon">Webtoon</option>
            <option value="ltr">Left to Right</option>
            <option value="rtl">Right to Left</option>
            <option value="double">Double Page</option>
          </select>
        </div>

        <div className="border-t border-line pt-4">
          <div className="flex items-center gap-1.5 text-sm font-medium text-fg">
            <Lock className="h-3.5 w-3.5 text-muted" />
            Private Vault PIN {hasVaultPin ? "(Set)" : "(Unset)"}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="password"
              value={vaultPin}
              onChange={(e) => setVaultPin(e.target.value)}
              placeholder="Enter new PIN (empty to clear)"
              className="flex-1 rounded-full border border-line bg-bg px-4 py-2 text-xs text-fg"
            />
            <button
              onClick={async () => {
                await updateVaultSetting("vault_pin", vaultPin);
                setVaultPin("");
              }}
              className="rounded-full bg-fg px-4 py-2 text-xs font-medium text-bg"
            >
              Save PIN
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-line pt-4">
          <div>
            <div className="text-sm font-medium text-fg">
              Export Unified Library
            </div>
            <div className="text-xs text-muted">
              Download library, categories &amp; saved searches as JSON
            </div>
          </div>
          <a
            href="/api/vault?export=1"
            download="soyo-vault-backup.json"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-4 py-2 text-xs font-medium text-fg hover:bg-sunken"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </a>
        </div>
      </section>
    </div>
  );
}
