import { defineConfig } from "@hebilicious/cssforge";

const scheme = (colors: { background: string; surface: string; text: string; muted: string; line: string; accent: string }) => ({
  value: { site: { value: colors, settings: { variantNameOnly: true } } },
});

export default defineConfig({
  colors: {
    palette: { value: {} },
    theme: {
      value: {
        light: scheme({ background: "#ffffff", surface: "#f6f8fa", text: "#1f2328", muted: "#59636e", line: "#d1d9e0", accent: "#4338ca" }),
        dark: scheme({ background: "#0d1117", surface: "#161b22", text: "#e6edf3", muted: "#9198a1", line: "#3d444d", accent: "#a5b4fc" }),
      },
      settings: {
        lightDark: {
          light: "light",
          dark: "dark",
          colorScheme: { light: '[data-theme="light"]', dark: '[data-theme="dark"]' },
        },
      },
    },
  },
});
