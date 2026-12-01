import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  server: {
    port: Number(process.env.VITE_PORT ?? 5201),
    strictPort: true,
  },
  resolve: {
    preserveSymlinks: true,
    dedupe: ["react", "react-dom", "lucide-react", "yjs", "y-protocols", "lib0"],
  },
});
