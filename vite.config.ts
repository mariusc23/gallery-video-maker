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
        file_handlers: [
          {
            accept: { "application/x-gallery-project": [".gallery"] },
            action: "/",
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
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
