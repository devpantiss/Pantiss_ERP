import { tenderServer } from "./scripts/tenderServer";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss(), tenderServer()],
  server: { watch: { ignored: ["**/public/odisha-tenders.json*", "**/.venv/**"] } },
  build: {
    target: "es2022",
    cssMinify: "lightningcss",
    rollupOptions: {
      output: {
        manualChunks: {
          motion: ["framer-motion"],
          router: ["react-router-dom"],
        },
      },
    },
  },
});
