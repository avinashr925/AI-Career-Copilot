"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark" | "system";
type ResolvedTheme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Read stored preference or default to 'system'
    const stored = localStorage.getItem("career_copilot_theme") as Theme | null;
    const initialTheme: Theme = stored || "system";
    setThemeState(initialTheme);

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = (currentTheme: Theme) => {
      const isSystemDark = mediaQuery.matches;
      const effectiveTheme: ResolvedTheme =
        currentTheme === "system" ? (isSystemDark ? "dark" : "light") : currentTheme;

      setResolvedTheme(effectiveTheme);

      if (effectiveTheme === "dark") {
        document.documentElement.classList.add("dark");
        document.documentElement.setAttribute("data-theme", "dark");
      } else {
        document.documentElement.classList.remove("dark");
        document.documentElement.setAttribute("data-theme", "light");
      }
    };

    applyTheme(initialTheme);
    setMounted(true);

    const handleSystemChange = () => {
      const currentStored = (localStorage.getItem("career_copilot_theme") as Theme | null) || "system";
      if (currentStored === "system") {
        applyTheme("system");
      }
    };

    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, []);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    localStorage.setItem("career_copilot_theme", newTheme);

    const isSystemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const effectiveTheme: ResolvedTheme =
      newTheme === "system" ? (isSystemDark ? "dark" : "light") : newTheme;

    setResolvedTheme(effectiveTheme);

    if (effectiveTheme === "dark") {
      document.documentElement.classList.add("dark");
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      document.documentElement.setAttribute("data-theme", "light");
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
