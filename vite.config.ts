import { cloudflare } from "@cloudflare/vite-plugin";
import { themeScript } from "@mariusc23/recipes/theme-switch";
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
    {
      name: "theme-before-paint",
      transformIndexHtml: () => [
        { children: themeScript, injectTo: "head", tag: "script" },
      ],
    },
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
              "image/heic": [".heic"],
              "image/heif": [".heif"],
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
        globIgnores: [
          "**/blaze_face_short_range-*",
          "**/heifDecode.worker-*.js",
          "**/places-*.js",
          "**/vision_wasm_internal-*",
        ],
        globPatterns: ["**/*.{js,css,html,svg,png}", "**/*-latin-wght-*.woff2"],
        navigateFallbackDenylist: [/^\/cdn-cgi\//],
        runtimeCaching: [
          {
            handler: "CacheFirst",
            options: {
              cacheableResponse: { statuses: [200] },
              cacheName: "lazy-assets",
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 365, maxEntries: 8 },
              plugins: [
                {
                  // The SPA fallback can answer a missing asset with the
                  // app page. Do not keep that page as the asset.
                  cacheWillUpdate: async ({ response }) =>
                    response.headers.get("content-type")?.includes("text/html")
                      ? null
                      : response,
                },
              ],
            },
            urlPattern:
              /\/assets\/(blaze_face_short_range|heifDecode\.worker|places|vision_wasm_internal)-[\w-]+\.(js|tflite|wasm)$/,
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
