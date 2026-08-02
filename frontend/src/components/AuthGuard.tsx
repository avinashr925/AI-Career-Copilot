"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useStore } from "@/store/useStore";
import { Sidebar } from "./Navigation/Sidebar";
import { Header } from "./Navigation/Header";
import { CommandPalette } from "./CommandPalette";
import { Loader2 } from "lucide-react";

const PUBLIC_ROUTES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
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

    const isPublicRoute = PUBLIC_ROUTES.includes(pathname);
    const isOnboardingRoute = pathname === "/onboarding";

    if (!user) {
      // Unauthenticated users are only allowed on public routes
      if (!isPublicRoute) {
        router.replace("/login");
      }
    } else {
      // Authenticated users
      if (!user.onboarding?.completed) {
        // Must complete onboarding first
        if (!isOnboardingRoute) {
          router.replace("/onboarding");
        }
      } else {
        // Onboarding complete: Cannot access auth pages or onboarding page
        if (isPublicRoute || isOnboardingRoute) {
          router.replace("/dashboard");
        }
      }
    }
  }, [user, authInitialized, pathname, router]);

  // Loading indicator on startup
  if (!authInitialized) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#0b0f19] space-y-4">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        <p className="text-xs text-gray-400 font-medium tracking-wide">
          Initializing Career Copilot...
        </p>
      </div>
    );
  }

  const isPublicRoute = PUBLIC_ROUTES.includes(pathname);
  const isOnboardingRoute = pathname === "/onboarding";

  // Enforce redirection state visibility (hide layout while redirecting)
  if (!user && !isPublicRoute) {
    return null;
  }
  if (user && !user.onboarding?.completed && !isOnboardingRoute) {
    return null;
  }
  if (user && user.onboarding?.completed && (isPublicRoute || isOnboardingRoute)) {
    return null;
  }

  // Full screen layout for public/onboarding pages
  if (isPublicRoute || isOnboardingRoute) {
    return <div className="w-full min-h-screen flex items-center justify-center bg-[#0b0f19]">{children}</div>;
  }

  // Dashboard layout for authenticated, onboarded users
  return (
    <div className="flex min-h-screen w-full bg-[#0b0f19]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 p-8 overflow-y-auto">{children}</main>
      </div>
      <CommandPalette />
    </div>
  );
}
