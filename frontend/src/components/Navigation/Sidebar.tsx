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
} from "lucide-react";

const NAV_ITEMS = [
  { name: "Executive Overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "My Profile", href: "/profile", icon: User },
  { name: "Resume Intelligence", href: "/resumes", icon: FileText },
  { name: "ATS Analysis Engine", href: "/analysis", icon: LineChart },
  { name: "Production RAG Copilot", href: "/copilot", icon: Bot, badge: "AI" },
  { name: "Job Tracker", href: "/jobs", icon: Briefcase },
  { name: "Career Intelligence", href: "/career", icon: Compass },
  { name: "GitHub Intelligence", href: "/github", icon: Github },
  { name: "Interview Preparation", href: "/interview", icon: Award },
  { name: "Notifications", href: "/notifications", icon: Bell },
  { name: "Settings", href: "/settings", icon: Settings },
  { name: "Admin Portal", href: "/admin", icon: ShieldAlert },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useStore();

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "CC";

  return (
    <aside className="w-64 bg-surface-card border-r border-surface-border flex flex-col h-screen sticky top-0 z-30">
      {/* Brand Header */}
      <div className="p-6 flex items-center justify-between border-b border-surface-border">
        <Link href="/dashboard" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/25 group-hover:scale-105 transition-transform">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-base bg-gradient-to-r from-white via-gray-200 to-indigo-200 bg-clip-text text-transparent">
              Career Copilot
            </h1>
            <span className="text-xs text-indigo-400 font-medium">Enterprise SaaS</span>
          </div>
        </Link>
      </div>

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group ${
                isActive
                  ? "bg-indigo-600/15 text-indigo-400 border border-indigo-500/20 shadow-sm"
                  : "text-gray-400 hover:text-white hover:bg-gray-800/50"
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 transition-colors ${isActive ? "text-indigo-400" : "text-gray-400 group-hover:text-white"}`} />
                <span>{item.name}</span>
              </div>
              {item.badge ? (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 rounded-md border border-indigo-500/30">
                  {item.badge}
                </span>
              ) : (
                <ChevronRight className={`w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity ${isActive ? "opacity-100 text-indigo-400" : "text-gray-500"}`} />
              )}
            </Link>
          );
        })}
      </div>

      {/* User Status Card */}
      <div className="p-4 border-t border-surface-border space-y-2">
        <div className="p-3 rounded-xl bg-gray-900/60 border border-surface-border flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center font-bold text-indigo-300 text-sm shrink-0">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-white truncate">{user?.name || "Candidate"}</p>
            <p className="text-[10px] text-gray-400 truncate">{user?.onboarding?.targetRole || "Staff Target"}</p>
          </div>
        </div>
        <button
          onClick={() => logout()}
          className="w-full py-2 px-3 rounded-xl hover:bg-red-500/10 text-gray-400 hover:text-red-400 text-xs font-semibold border border-transparent hover:border-red-500/20 transition-all flex items-center justify-center gap-2"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>
    </aside>
  );
}
