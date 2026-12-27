// index.html sets the same colors before the first paint.
const TITLEBAR_COLORS = { dark: "#09090b", light: "#ffffff" };

export function startTitlebarColor(): void {
  const root = document.documentElement;
  const apply = () =>
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        "content",
        TITLEBAR_COLORS[root.classList.contains("dark") ? "dark" : "light"]
      );
  apply();
  new MutationObserver(apply).observe(root, { attributeFilter: ["class"] });
}
