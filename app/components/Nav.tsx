"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock, LockOpen, Magnet, Moon, Settings, Sun, User } from "lucide-react";
import { useTheme } from "@/app/lib/useTheme";
import ProfileModal from "./ProfileModal";
import TorrentModal from "./TorrentModal";
import type { UserProfile } from "@/app/lib/db";

interface NavProps {
  isUnlocked?: boolean;
  hasPin?: boolean;
  onUnlock?: () => void;
  onLock?: () => void;
}

const LINKS = [
  { href: "/", label: "Board" },
  { href: "/discover", label: "Discover" },
  { href: "/browse", label: "Library" },
  { href: "/config", label: "Addons" },
];

export default function Nav({ isUnlocked, hasPin, onUnlock, onLock }: NavProps) {
  const pathname = usePathname();
  const { resolved, toggle, mounted } = useTheme();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [activeUser, setActiveUser] = useState<UserProfile | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showTorrentModal, setShowTorrentModal] = useState(false);

  const fetchUsers = async () => {
    try {
      const res = await fetch("/api/users");
      if (res.ok) {
        const json = await res.json();
        setUsers(json.users ?? []);
        setActiveUser(json.activeUser ?? null);
      }
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  return (
    <nav className="sticky top-0 z-50 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex h-[var(--nav-height)] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 text-fg">
            <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-accent text-xs font-medium text-accent-fg">
              夢
            </span>
            <span className="text-base font-medium tracking-tight">SOYO</span>
          </Link>

          <div className="hidden items-center gap-6 md:flex">
            {LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`text-xs tracking-wide transition-colors ${
                    active
                      ? "font-semibold text-fg underline decoration-fg/50 underline-offset-4"
                      : "text-muted hover:text-fg"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Stream Torrent Button */}
          <button
            onClick={() => setShowTorrentModal(true)}
            title="Stream Online Torrent / Magnet"
            className="flex items-center gap-1.5 rounded-full border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-sunken"
          >
            <Magnet className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Torrent</span>
          </button>

          {/* Active Profile PFP Switcher Button */}
          <button
            onClick={() => setShowProfileModal(true)}
            title={`Active profile: ${activeUser?.name ?? "Main Profile"}`}
            className="flex items-center gap-2 rounded-full border border-line bg-elevated p-1 pr-2.5 transition-colors hover:bg-sunken"
          >
            <div className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-sunken text-xs">
              {activeUser?.avatar?.startsWith("/") ? (
                <img src={activeUser.avatar} alt={activeUser.name} className="h-full w-full object-cover" />
              ) : (
                <span>{activeUser?.avatar ?? "🍿"}</span>
              )}
            </div>
            <span className="hidden sm:inline text-xs font-medium text-fg max-w-[90px] truncate">
              {activeUser?.name ?? "Profile"}
            </span>
          </button>

          {hasPin &&
            (isUnlocked ? (
              <button
                onClick={onLock}
                title="Lock private folders"
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-danger transition-colors hover:bg-inset"
              >
                <LockOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Lock</span>
              </button>
            ) : (
              <button
                onClick={onUnlock}
                title="Unlock private folders"
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted transition-colors hover:bg-inset hover:text-fg"
              >
                <Lock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Unlock</span>
              </button>
            ))}

          <button
            onClick={toggle}
            title="Toggle theme"
            aria-label="Toggle theme"
            className="rounded-full p-2 text-muted transition-colors hover:bg-inset hover:text-fg"
          >
            {mounted && resolved === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          <Link
            href="/config"
            title="Settings"
            className={`hidden rounded-full p-2 transition-colors hover:bg-inset hover:text-fg md:inline-flex ${
              pathname === "/config" ? "text-fg" : "text-muted"
            }`}
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <ProfileModal
        open={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        onProfileChanged={fetchUsers}
        activeUser={activeUser}
        users={users}
      />

      <TorrentModal
        open={showTorrentModal}
        onClose={() => setShowTorrentModal(false)}
      />
    </nav>
  );
}
