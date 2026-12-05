"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { Search, Bell, Command, User, Sun, Moon, Laptop, Check, ChevronRight, Menu } from "lucide-react";
import { useStore } from "@/store/useStore";
import { useTheme } from "@/components/ThemeProvider";
import Link from "next/link";

const ROUTE_LABELS: Record<string, { section: string; title: string }> = {
  "/dashboard": { section: "Overview", title: "Executive Dashboard" },
  "/resumes": { section: "Career", title: "My Resume Workspace" },
  "/jobs": { section: "Career", title: "Job Discovery & Applications" },
  "/analysis": { section: "Career", title: "ATS Resume Analysis" },
  "/career": { section: "Career", title: "Skill Gap Matrix" },
  "/copilot": { section: "AI Tools", title: "Autonomous AI Copilot" },
  "/interview": { section: "AI Tools", title: "System Design Mock Interviews" },
  "/github": { section: "AI Tools", title: "GitHub Code Intelligence" },
  "/profile": { section: "Account", title: "Candidate Profile" },
  "/settings": { section: "Account", title: "Settings & Security" },
  "/notifications": { section: "Account", title: "Notification Feed" },
  "/admin": { section: "Account", title: "Admin Portal" },
  "/evals": { section: "AI Tools", title: "Offline AI Evaluation" },
  "/privacy": { section: "Account", title: "Privacy Policy & GDPR" },
  "/status": { section: "System", title: "Service Status" },
};

export function Header() {
  const pathname = usePathname();
  const { setCommandPaletteOpen, setMobileSidebarOpen, unreadNotificationsCount } = useStore();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [themeDropdownOpen, setThemeDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const breadcrumb = ROUTE_LABELS[pathname] || { section: "Career Copilot", title: "Intelligence Platform" };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setThemeDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header className="h-16 border-b border-slate-200 dark:border-surface-border bg-white/80 dark:bg-surface-card/60 backdrop-blur-md px-6 md:px-8 flex items-center justify-between sticky top-0 z-20 transition-colors">
      {/* Left: Mobile drawer trigger + Breadcrumbs */}
      <div className="flex items-center gap-3 text-xs">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(true)}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-gray-900/80 border border-slate-200 dark:border-surface-border text-slate-600 dark:text-gray-300"
        >
          <Menu className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-slate-400 dark:text-gray-500 font-medium">{breadcrumb.section}</span>
          <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-slate-300 dark:text-gray-600" />
          <span className="text-slate-900 dark:text-white font-semibold">{breadcrumb.title}</span>
        </div>
      </div>

      {/* Middle & Right Actions */}
      <div className="flex items-center gap-3">
        {/* Search / Command Palette Button */}
        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-gray-900/80 border border-slate-200 dark:border-surface-border text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-gray-700 transition-all text-xs w-48 md:w-60"
        >
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-gray-400" />
          <span className="flex-1 text-left truncate">Search or ask...</span>
          <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-[10px] text-slate-500 dark:text-gray-400 flex items-center gap-0.5 shadow-sm">
            <Command className="w-3 h-3" /> K
          </kbd>
        </button>

        {/* Theme Selector Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setThemeDropdownOpen((prev) => !prev)}
            aria-label="Toggle theme"
            className="p-2 rounded-xl bg-slate-100 dark:bg-gray-900/80 border border-slate-200 dark:border-surface-border text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-gray-700 transition-all flex items-center justify-center"
            title={`Current theme: ${theme} (${resolvedTheme})`}
          >
            {resolvedTheme === "dark" ? (
              <Moon className="w-4 h-4 text-indigo-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
          </button>

          {themeDropdownOpen && (
            <div className="absolute right-0 mt-2 w-44 rounded-2xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wider">
                Theme
              </div>

              <button
                onClick={() => {
                  setTheme("light");
                  setThemeDropdownOpen(false);
                }}
                className={`w-full px-3 py-2 text-xs flex items-center justify-between text-left transition-colors ${
                  theme === "light"
                    ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-gray-800"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Sun className="w-3.5 h-3.5 text-amber-500" /> Light Mode
                </span>
                {theme === "light" && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
              </button>

              <button
                onClick={() => {
                  setTheme("dark");
                  setThemeDropdownOpen(false);
                }}
                className={`w-full px-3 py-2 text-xs flex items-center justify-between text-left transition-colors ${
                  theme === "dark"
                    ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-gray-800"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Moon className="w-3.5 h-3.5 text-indigo-400" /> Dark Mode
                </span>
                {theme === "dark" && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
              </button>

              <button
                onClick={() => {
                  setTheme("system");
                  setThemeDropdownOpen(false);
                }}
                className={`w-full px-3 py-2 text-xs flex items-center justify-between text-left transition-colors ${
                  theme === "system"
                    ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-gray-800"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Laptop className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400" /> System Mode
                </span>
                {theme === "system" && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
              </button>
            </div>
          )}
        </div>

        {/* Notifications Button */}
        <Link
          href="/notifications"
          aria-label="Notifications"
          className="relative p-2 rounded-xl bg-slate-100 dark:bg-gray-900/80 border border-slate-200 dark:border-surface-border text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-gray-700 transition-all"
        >
          <Bell className="w-4 h-4" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-indigo-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white dark:border-surface-card">
              {unreadNotificationsCount}
            </span>
          )}
        </Link>

        {/* User Profile */}
        <Link
          href="/settings"
          aria-label="Account settings"
          className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-200/60 dark:hover:bg-gray-800/50 transition-colors"
        >
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white text-xs shadow-sm">
            <User className="w-4 h-4" />
          </div>
        </Link>
      </div>
    </header>
  );
}
