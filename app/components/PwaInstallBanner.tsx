"use client";

import React, { useEffect, useState } from "react";
import { Download, PlusSquare, Share, X } from "lucide-react";

const DISMISS_KEY = "yume_install_banner_dismissed";
const COOLDOWN_DAYS = 7;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaInstallBanner() {
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    try {
      const dismissedAt = localStorage.getItem(DISMISS_KEY);
      if (dismissedAt) {
        const days = (Date.now() - Number(dismissedAt)) / (1000 * 60 * 60 * 24);
        if (days < COOLDOWN_DAYS) return;
      }
    } catch {
      // ignore storage restrictions
    }

    const ua = window.navigator.userAgent || "";
    const ios = /iPhone|iPad|iPod/i.test(ua);
    const mobile =
      ios ||
      /Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
      (window.innerWidth < 768 && "ontouchstart" in window);

    if (!mobile) return;
    setIsIos(ios);

    if (ios) {
      const t = setTimeout(() => setVisible(true), 2500);
      return () => clearTimeout(t);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    setShowIosGuide(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  };

  const install = async () => {
    if (isIos) {
      setShowIosGuide((v) => !v);
      return;
    }
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === "accepted") setVisible(false);
    setDeferredPrompt(null);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-sm border border-[#dcd2bf] bg-[#f8f4ea] p-3.5 shadow-xl md:bottom-4 md:left-auto md:right-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#23201c] text-sm text-[#f5efe2]">
            夢
          </div>
          <div>
            <div className="text-xs font-semibold text-[#1f1d1a]">
              Install Yume App
            </div>
            <div className="text-[11px] text-[#6e675c]">
              Full-screen PWA reader &amp; streamer on your device
            </div>
          </div>
        </div>
        <button
          onClick={dismiss}
          className="rounded-sm p-1 text-[#6e675c] hover:text-[#1f1d1a]"
          aria-label="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {showIosGuide ? (
        <div className="mt-2.5 rounded-sm border border-[#dcd2bf] bg-[#f2ebdc] p-2.5 text-[11px] text-[#4a453d]">
          Tap <Share className="mx-0.5 inline h-3 w-3" /> Share in Safari, then{" "}
          <PlusSquare className="mx-0.5 inline h-3 w-3" />{" "}
          <strong>Add to Home Screen</strong>.
        </div>
      ) : (
        <div className="mt-2.5 flex justify-end gap-2">
          <button
            onClick={dismiss}
            className="rounded-sm px-2.5 py-1 text-xs text-[#6e675c]"
          >
            Later
          </button>
          <button
            onClick={install}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#23201c] px-3 py-1 text-xs font-medium text-[#f5efe2]"
          >
            <Download className="h-3 w-3" />
            Install
          </button>
        </div>
      )}
    </div>
  );
}
