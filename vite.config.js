import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const VENDOR_CHUNKS = {
  "vendor-react": ["react", "react-dom", "react-router", "react-router-dom"],
  "vendor-firebase": ["firebase", "@firebase"],
  "vendor-icons": ["lucide-react"],
  "vendor-export-pdf": ["html2pdf.js", "jspdf", "jspdf-autotable", "html2canvas"],
  "vendor-export-xlsx": ["xlsx"],
  "vendor-export-media": ["html-to-image", "jszip", "qrcode.react"],
};

function resolveVendorChunk(id) {
  if (!id.includes("node_modules")) return undefined;
  for (const [chunkName, packages] of Object.entries(VENDOR_CHUNKS)) {
    if (packages.some((pkg) => id.includes(`/node_modules/${pkg}/`))) {
      return chunkName;
    }
  }
  return "vendor";
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],

  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
  },

  build: {
    target: "es2020",
    sourcemap: mode !== "production",
    chunkSizeWarningLimit: 650,

    rollupOptions: {
      output: {
        manualChunks: resolveVendorChunk,
      },
    },
  },

  esbuild: {
    legalComments: "none",
    drop: mode === "production" ? ["debugger"] : [],
  },
}));