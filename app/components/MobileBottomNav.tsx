"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookMarked, Compass, Home, Settings } from "lucide-react";

const TABS = [
  { href: "/", label: "Board", icon: Home },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/browse", label: "Library", icon: BookMarked },
  { href: "/config", label: "Addons", icon: Settings },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();
  if (pathname?.startsWith("/stream")) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 pb-[env(safe-area-inset-bottom)] md:hidden">
      <nav className="pointer-events-auto flex items-center gap-1 rounded-full border border-line bg-elevated/95 p-1.5 shadow-xl backdrop-blur-xl">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 rounded-full transition-all ${
                active
                  ? "bg-fg px-4 py-2 text-xs font-medium text-bg shadow-sm"
                  : "p-2.5 text-muted hover:text-fg"
              }`}
              aria-label={label}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {active && <span>{label}</span>}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
