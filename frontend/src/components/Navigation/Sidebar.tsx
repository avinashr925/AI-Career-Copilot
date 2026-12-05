"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/store/useStore";
import {
  LayoutDashboard,
  FileText,
  LineChart,
  Bot,
  Compass,
  Github,
  Award,
  Bell,
  Settings,
  ShieldAlert,
  Sparkles,
  ChevronRight,
  Briefcase,
  User,
  LogOut,
  X,
} from "lucide-react";

interface NavGroup {
  section: string;
  items: Array<{
    name: string;
    href: string;
    icon: any;
    badge?: string;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    section: "Overview",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    ],
  },
  {
    section: "Career",
    items: [
      { name: "My Resume", href: "/resumes", icon: FileText },
      { name: "Discover Jobs", href: "/jobs", icon: Briefcase },
      { name: "ATS Analysis", href: "/analysis", icon: LineChart },
      { name: "Skill Gaps", href: "/career", icon: Compass },
    ],
  },
  {
    section: "AI Tools",
    items: [
      { name: "AI Copilot", href: "/copilot", icon: Bot, badge: "Agent" },
      { name: "Mock Interviews", href: "/interview", icon: Award },
      { name: "GitHub Impact", href: "/github", icon: Github },
      { name: "AI Evals", href: "/evals", icon: LineChart },
    ],
  },
  {
    section: "Account",
    items: [
      { name: "My Profile", href: "/profile", icon: User },
      { name: "Notifications", href: "/notifications", icon: Bell },
      { name: "Settings", href: "/settings", icon: Settings },
      { name: "Admin Portal", href: "/admin", icon: ShieldAlert },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout, mobileSidebarOpen, setMobileSidebarOpen, unreadNotificationsCount } = useStore();

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "CC";

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.href !== "/admin" || user?.role === "admin"),
  })).filter((g) => g.items.length > 0);

  return (
    <>
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-surface-card border-r border-slate-200 dark:border-surface-border flex flex-col h-screen transition-transform duration-200 select-none lg:sticky lg:top-0 lg:z-30 lg:translate-x-0 ${
          mobileSidebarOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="p-5 flex items-center justify-between border-b border-slate-200 dark:border-surface-border">
          <Link href="/dashboard" onClick={() => setMobileSidebarOpen(false)} className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-md shadow-indigo-500/25 group-hover:scale-105 transition-transform">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-sm text-slate-900 dark:text-white leading-tight">
                Career Copilot
              </h1>
              <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">Job Intelligence</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nav List Grouped by Domain */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {visibleGroups.map((group) => (
            <div key={group.section} className="space-y-1">
              <div className="px-3 pb-1.5 text-[11px] font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wider">
                {group.section}
              </div>
              {group.items.map((item) => {
                const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
                const Icon = item.icon;
                const badgeText =
                  item.href === "/notifications" && unreadNotificationsCount > 0
                    ? String(unreadNotificationsCount)
                    : item.badge;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileSidebarOpen(false)}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all group ${
                      isActive
                        ? "bg-indigo-50 dark:bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/20 shadow-sm"
                        : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-gray-800/50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        className={`w-4 h-4 transition-colors ${
                          isActive
                            ? "text-indigo-600 dark:text-indigo-400"
                            : "text-slate-400 dark:text-gray-500 group-hover:text-slate-900 dark:group-hover:text-white"
                        }`}
                      />
                      <span>{item.name}</span>
                    </div>
                    {badgeText ? (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 rounded-md border border-indigo-200 dark:border-indigo-500/30">
                        {badgeText}
                      </span>
                    ) : (
                      <ChevronRight
                        className={`w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity ${
                          isActive ? "opacity-100 text-indigo-600 dark:text-indigo-400" : "text-slate-400 dark:text-gray-600"
                        }`}
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>

        {/* User Footer Card */}
        <div className="p-3 border-t border-slate-200 dark:border-surface-border space-y-2">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-surface-border flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-600/30 border border-indigo-200 dark:border-indigo-500/40 flex items-center justify-center font-bold text-indigo-600 dark:text-indigo-300 text-xs shrink-0">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user?.name || "Candidate"}</p>
              <p className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                {user?.onboarding?.targetRole || "Career Copilot Member"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full py-1.5 px-3 rounded-lg hover:bg-rose-50 dark:hover:bg-red-500/10 text-slate-500 dark:text-gray-400 hover:text-rose-600 dark:hover:text-red-400 text-xs font-medium border border-transparent hover:border-rose-200 dark:hover:border-red-500/20 transition-all flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
