"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useStore } from "@/store/useStore";
import { Sidebar } from "./Navigation/Sidebar";
import { Header } from "./Navigation/Header";
import { CommandPalette } from "./CommandPalette";
import { Loader2 } from "lucide-react";

const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/auth/callback",
  "/status",
  "/privacy",
];

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, authInitialized, initAuth } = useStore();

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  useEffect(() => {
    if (!authInitialized) return;

    const isPublic = PUBLIC_ROUTES.includes(pathname);
    const isOnboarding = pathname === "/onboarding";

    if (!user) {
      // Unauthenticated users can only view public routes
      if (!isPublic) {
        router.replace("/login");
      }
    } else {
      // Authenticated users
      if (!user.onboarding?.completed) {
        // If onboarding is not completed, redirect to /onboarding unless already there
        if (!isOnboarding && pathname !== "/") {
          router.replace("/onboarding");
        }
      } else {
        // If onboarding is complete, prevent access to login/signup/onboarding
        if (pathname === "/login" || pathname === "/signup" || isOnboarding) {
          router.replace("/dashboard");
        } else if (pathname.startsWith("/admin") && user.role !== "admin") {
          router.replace("/dashboard");
        }
      }
    }
  }, [user, authInitialized, pathname, router]);

  // Loading state during auth check
  if (!authInitialized) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 dark:bg-[#0b0f19] space-y-4">
        <Loader2 className="w-8 h-8 text-indigo-600 dark:text-indigo-500 animate-spin" />
        <p className="text-xs text-slate-500 dark:text-gray-400 font-medium tracking-wide">
          Initializing Career Copilot...
        </p>
      </div>
    );
  }

  const isPublic = PUBLIC_ROUTES.includes(pathname);
  const isOnboarding = pathname === "/onboarding";

  // If unauthenticated and trying to access a protected route, hold rendering while redirecting
  if (!user && !isPublic) {
    return null;
  }

  // If authenticated but not onboarded and trying to access dashboard/protected routes
  if (user && !user.onboarding?.completed && !isOnboarding && pathname !== "/" && !isPublic) {
    return null;
  }

  // Admin route guard
  if (user && pathname.startsWith("/admin") && user.role !== "admin") {
    return null;
  }

  // If on a public route or landing page or onboarding
  if (isPublic || isOnboarding) {
    // If on landing page ("/") and authenticated, show standard header/navbar within page itself
    if (pathname === "/") {
      return <div className="w-full min-h-screen bg-slate-50 dark:bg-[#0b0f19]">{children}</div>;
    }
    return (
      <div className="w-full min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b0f19]">
        {children}
      </div>
    );
  }

  // Dashboard authenticated app shell
  return (
    <div className="flex min-h-screen w-full bg-slate-50 dark:bg-[#0b0f19] text-slate-900 dark:text-gray-100 transition-colors">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 p-6 md:p-8 overflow-y-auto">{children}</main>
      </div>
      <CommandPalette />
    </div>
  );
}
