import { create } from "zustand";

export type ColorScheme = "dark" | "light" | "system";

// index.html reads the same key before the first paint.
const STORAGE_KEY = "color-scheme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const TITLEBAR_COLORS = { dark: "#1b1b21", light: "#f6f6f9" };

export const useColorScheme = create<{ scheme: ColorScheme }>(() => ({
  scheme: readStoredScheme(),
}));

export function setColorScheme(scheme: ColorScheme): void {
  localStorage.setItem(STORAGE_KEY, scheme);
  useColorScheme.setState({ scheme });
}

export function startColorScheme(): () => void {
  const query = window.matchMedia(DARK_QUERY);
  const apply = () => {
    const { scheme } = useColorScheme.getState();
    const isDark = scheme === "dark" || (scheme === "system" && query.matches);
    document.documentElement.classList.toggle("dark", isDark);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", TITLEBAR_COLORS[isDark ? "dark" : "light"]);
  };
  apply();
  query.addEventListener("change", apply);
  const unsubscribe = useColorScheme.subscribe(apply);
  return () => {
    query.removeEventListener("change", apply);
    unsubscribe();
  };
}

function readStoredScheme(): ColorScheme {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "dark" || stored === "light" ? stored : "system";
}
