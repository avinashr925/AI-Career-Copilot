import { create } from "zustand";
import { apiFetch } from "@/lib/api";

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
    graduationYear?: number;
    currentSemester?: number;
    cgpa?: number;
    skills: string[];
    programmingLanguages: string[];
    interests: string[];
    preferredRoles: string[];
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
  unreadNotificationsCount: number;
  setUser: (user: UserProfile | null, token?: string) => void;
  logout: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setUnreadNotificationsCount: (count: number) => void;
  initAuth: () => Promise<void>;
  fetchUser: () => Promise<void>;
}

export const useStore = create<AppState>((set, get) => ({
  user: null,
  token: null,
  authInitialized: false,
  commandPaletteOpen: false,
  unreadNotificationsCount: 0,
  setUser: (user, token) => {
    if (token) {
      localStorage.setItem("accessToken", token);
    } else if (token === null) {
      localStorage.removeItem("accessToken");
    }
    set({ user, token: token || null });
  },
  logout: async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch (err) {
      console.warn("Logout request failed:", err);
    }
    localStorage.removeItem("accessToken");
    set({ user: null, token: null });
  },
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setUnreadNotificationsCount: (count) => set({ unreadNotificationsCount: count }),
  initAuth: async () => {
    if (get().authInitialized) return;
    const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
    if (token) {
      set({ token });
      try {
        await get().fetchUser();
      } catch (err) {
        console.error("Failed to restore session:", err);
        localStorage.removeItem("accessToken");
        set({ user: null, token: null });
      }
    }
    set({ authInitialized: true });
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

