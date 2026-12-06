import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// The hosted artifact is not an installable site, so leave the PWA tags out of that build.
const stripPwa = { name: "strip-pwa-tags", transformIndexHtml: (html: string) => html.replace(/<!-- pwa:start -->[\s\S]*?<!-- pwa:end -->\s*/, "") };

export default defineConfig(({ mode }) => mode.startsWith("artifact")
  // One self-contained HTML file for publishing as a Claude artifact
  ? { plugins: [react(), viteSingleFile(), stripPwa], resolve: { alias: { "@": path.resolve(__dirname, "./src") } }, build: { outDir: "dist-artifact" } }
  : {
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          charts: ["recharts"],
          supabase: ["@supabase/supabase-js"],
          ui: ["@radix-ui/react-dialog", "@radix-ui/react-select", "@radix-ui/react-tabs", "@dnd-kit/core", "@dnd-kit/sortable"],
        },
      },
    },
  },
});
