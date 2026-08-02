"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/store/useStore";
import {
  Search,
  FileText,
  LineChart,
  Bot,
  Compass,
  Github,
  Award,
  Bell,
  Settings,
  ShieldAlert,
  LayoutDashboard,
  X,
} from "lucide-react";

const ACTIONS = [
  { name: "Executive Overview Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Manage & Upload Resumes", href: "/resumes", icon: FileText },
  { name: "Run ATS Resume Analysis", href: "/analysis", icon: LineChart },
  { name: "Ask Production RAG AI Copilot", href: "/copilot", icon: Bot },
  { name: "View Skill Gap & Career Roadmap", href: "/career", icon: Compass },
  { name: "Analyze GitHub Repositories", href: "/github", icon: Github },
  { name: "Practice Mock Interview (DSA / Design)", href: "/interview", icon: Award },
  { name: "View Notifications", href: "/notifications", icon: Bell },
  { name: "Account Settings & Sessions", href: "/settings", icon: Settings },
  { name: "Enterprise Admin Portal", href: "/admin", icon: ShieldAlert },
];

export function CommandPalette() {
  const { commandPaletteOpen, setCommandPaletteOpen } = useStore();
  const [query, setQuery] = useState("");
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      }
      if (e.key === "Escape") {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  if (!commandPaletteOpen) return null;

  const filtered = ACTIONS.filter((a) =>
    a.name.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-28 px-4">
      <div className="w-full max-w-xl bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-4 border-b border-gray-800 flex items-center gap-3">
          <Search className="w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Type a command or module name..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent border-none text-white focus:outline-none text-sm placeholder-gray-500"
            autoFocus
          />
          <button
            onClick={() => setCommandPaletteOpen(false)}
            className="p-1 rounded-lg hover:bg-gray-800 text-gray-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-gray-500">
              No matching commands found.
            </div>
          ) : (
            filtered.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.href}
                  onClick={() => {
                    router.push(action.href);
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-gray-300 hover:text-white hover:bg-indigo-600/20 hover:border-indigo-500/30 border border-transparent transition-all text-left"
                >
                  <Icon className="w-4 h-4 text-indigo-400" />
                  <span>{action.name}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
