import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // React 19 + Radix + Zod 4 + React Router put the shared vendor chunk near 700 kB
  // (≈210 kB gzip). Pages are lazy-loaded; revisit if the main chunk keeps growing.
  build: { chunkSizeWarningLimit: 800 },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // Zod schemas and constants shared with the llm Edge Function (CLAUDE.md layout).
      "@shared": path.resolve(import.meta.dirname, "supabase/functions/_shared"),
    },
  },
})
