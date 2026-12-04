import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    VitePWA({
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        background_color: "#ffffff",
        description:
          "Make slideshow videos and Final Cut Pro projects from your photos.",
        display: "standalone",
        display_override: ["window-controls-overlay"],
        file_handlers: [
          {
            accept: { "application/x-gallery-project": [".gallery"] },
            action: "/?launch=file",
          },
          {
            accept: {
              "image/gif": [".gif"],
              "image/jpeg": [".jpg", ".jpeg"],
              "image/png": [".png"],
              "image/webp": [".webp"],
              "video/mp4": [".mp4", ".m4v"],
              "video/quicktime": [".mov"],
              "video/webm": [".webm"],
            },
            action: "/?launch=file",
          },
        ],
        icons: [
          { sizes: "192x192", src: "pwa-192x192.png", type: "image/png" },
          { sizes: "512x512", src: "pwa-512x512.png", type: "image/png" },
          {
            purpose: "maskable",
            sizes: "512x512",
            src: "maskable-512x512.png",
            type: "image/png",
          },
        ],
        launch_handler: { client_mode: "navigate-new" },
        name: "Gallery Video Maker",
        short_name: "Gallery Video",
        shortcuts: [
          {
            icons: [{ sizes: "192x192", src: "pwa-192x192.png" }],
            name: "New project",
            url: "/?launch=new",
          },
          {
            icons: [{ sizes: "192x192", src: "pwa-192x192.png" }],
            name: "Open project…",
            url: "/?launch=open",
          },
        ],
        theme_color: "#ffffff",
      },
      registerType: "prompt",
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,wasm,tflite}"],
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/cdn-cgi\//],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
