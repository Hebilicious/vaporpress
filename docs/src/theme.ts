const key = "theme";
const root = document.documentElement;
const dark = matchMedia("(prefers-color-scheme: dark)");

const isTheme = (value: string | null) => value === "light" || value === "dark";

const read = () => {
  try {
    const value = localStorage.getItem(key);
    return isTheme(value) ? value : undefined;
  } catch {
    return undefined;
  }
};

const apply = (theme: string | undefined) => {
  if (theme === undefined) {
    root.removeAttribute("data-theme");
    root.style.removeProperty("color-scheme");
    return;
  }
  root.dataset["theme"] = theme;
  // The Vite dev server adds the stylesheet from a module script, after this script, so the [data-theme] rules miss the first paint.
  root.style.colorScheme = theme;
};

const toggle = () => {
  const current = root.dataset["theme"] ?? (dark.matches ? "dark" : "light");
  const next = current === "dark" ? "light" : "dark";
  apply(next);
  try {
    localStorage.setItem(key, next);
  } catch {}
};

apply(read());

document.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("[data-theme-toggle]") !== null) toggle();
});

addEventListener("storage", (event) => {
  if (event.key === key || event.key === null) apply(read());
});
