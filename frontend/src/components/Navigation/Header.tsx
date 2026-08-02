"use client";

import { Search, Bell, Command, User, Sparkles } from "lucide-react";
import { useStore } from "@/store/useStore";
import Link from "next/link";

export function Header() {
  const { setCommandPaletteOpen, unreadNotificationsCount } = useStore();

  return (
    <header className="h-16 border-b border-surface-border bg-surface-card/60 backdrop-blur-md px-8 flex items-center justify-between sticky top-0 z-20">
      {/* Search / Command Palette Button */}
      <button
        onClick={() => setCommandPaletteOpen(true)}
        className="flex items-center gap-3 px-4 py-2 rounded-xl bg-gray-900/80 border border-surface-border text-gray-400 hover:text-white hover:border-gray-700 transition-all text-xs w-72"
      >
        <Search className="w-4 h-4 text-gray-400" />
        <span className="flex-1 text-left">Search modules or actions...</span>
        <kbd className="px-1.5 py-0.5 rounded bg-gray-800 border border-gray-700 text-[10px] text-gray-400 flex items-center gap-0.5">
          <Command className="w-3 h-3" /> K
        </kbd>
      </button>

      {/* Right Action Icons */}
      <div className="flex items-center gap-4">
        {/* Tier 1 Companies Target Badge */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
          <span>Tier-1 Target: Google / MSFT / OpenAI</span>
        </div>

        {/* Notifications Button */}
        <Link
          href="/notifications"
          className="relative p-2 rounded-xl bg-gray-900/80 border border-surface-border text-gray-400 hover:text-white hover:border-gray-700 transition-all"
        >
          <Bell className="w-4 h-4" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-indigo-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-surface-card">
              {unreadNotificationsCount}
            </span>
          )}
        </Link>

        {/* User Profile */}
        <Link
          href="/settings"
          className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-gray-800/50 transition-colors"
        >
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white text-xs">
            <User className="w-4 h-4" />
          </div>
        </Link>
      </div>
    </header>
  );
}
