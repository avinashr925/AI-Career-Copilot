import { create } from "zustand";
import { apiFetch, getAccessToken, refreshAccessToken, setAccessToken } from "@/lib/api";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  isEmailVerified: boolean;
  avatarUrl?: string;
  onboarding: {
    completed: boolean;
    currentStep: number;
    totalSteps: number;
    targetRole?: string;
    experienceLevel?: string;
    careerGoals?: string;
    targetCompanies: string[];
    githubUsername?: string;
    linkedinUrl?: string;
    portfolioUrl?: string;
    learningPreferences: string[];
    college?: string;
    degree?: string;
    branch?: string;
    graduationYear?: number;
    currentSemester?: number;
    cgpa?: number;
    skills: string[];
    programmingLanguages: string[];
    interests: string[];
    preferredRoles: string[];
    preferredLocations?: string[];
    workModePreference?: string;
    jobTypePreference?: string;
    leetcodeUsername?: string;
    codeforcesUsername?: string;
    hackerrankUsername?: string;
    shortTermGoal?: string;
    longTermGoal?: string;
    resume?: any;
  };
}

interface AppState {
  user: UserProfile | null;
  token: string | null;
  authInitialized: boolean;
  commandPaletteOpen: boolean;
  mobileSidebarOpen: boolean;
  unreadNotificationsCount: number;
  setUser: (user: UserProfile | null, token?: string | null) => void;
  logout: () => Promise<void>;
  setCommandPaletteOpen: (open: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setUnreadNotificationsCount: (count: number) => void;
  refreshUnreadCount: () => Promise<void>;
  initAuth: () => Promise<void>;
  fetchUser: () => Promise<void>;
}

export const useStore = create<AppState>((set, get) => ({
  user: null,
  token: null,
  authInitialized: false,
  commandPaletteOpen: false,
  mobileSidebarOpen: false,
  unreadNotificationsCount: 0,
  setUser: (user, token) => {
    if (token !== undefined) {
      setAccessToken(token);
      set({ user, token });
    } else {
      set({ user, token: get().token ?? getAccessToken() });
    }
  },
  logout: async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch (err) {
      console.warn("Logout request failed:", err);
    }
    setAccessToken(null);
    set({ user: null, token: null, unreadNotificationsCount: 0 });
  },
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
  setUnreadNotificationsCount: (count) => set({ unreadNotificationsCount: count }),
  refreshUnreadCount: async () => {
    try {
      const res = await apiFetch<{ success: boolean; data: { unreadCount: number } }>("/notifications/unread-count");
      if (res.success && typeof res.data?.unreadCount === "number") {
        set({ unreadNotificationsCount: res.data.unreadCount });
      }
    } catch {
      // Ignore notification badge errors when unauthenticated or offline
    }
  },
  initAuth: async () => {
    if (get().authInitialized) return;
    try {
      const refreshedToken = await refreshAccessToken();
      if (refreshedToken) {
        set({ token: refreshedToken });
        await get().fetchUser();
        await get().refreshUnreadCount();
      } else {
        setAccessToken(null);
        set({ user: null, token: null });
      }
    } catch (err) {
      console.error("Failed to restore session:", err);
      setAccessToken(null);
      set({ user: null, token: null });
    } finally {
      set({ authInitialized: true });
    }
  },
  fetchUser: async () => {
    try {
      const res = await apiFetch<{ success: boolean; data: { user: UserProfile } }>("/auth/me");
      if (res.success && res.data?.user) {
        set({ user: res.data.user });
      }
    } catch (err) {
      // Try refresh token route
      try {
        const refreshRes = await apiFetch<{ success: boolean; data: { accessToken: string } }>("/auth/refresh", {
          method: "POST",
        });
        if (refreshRes.success && refreshRes.data?.accessToken) {
          const newToken = refreshRes.data.accessToken;
          localStorage.setItem("accessToken", newToken);
          set({ token: newToken });
          const retryRes = await apiFetch<{ success: boolean; data: { user: UserProfile } }>("/auth/me");
          if (retryRes.success && retryRes.data?.user) {
            set({ user: retryRes.data.user });
            return;
          }
        }
      } catch (refreshErr) {
        console.warn("Refresh token invalid or missing");
      }
      localStorage.removeItem("accessToken");
      set({ user: null, token: null });
      throw err;
    }
  },
}));

