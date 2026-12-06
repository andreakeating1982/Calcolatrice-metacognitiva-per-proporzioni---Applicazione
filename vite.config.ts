import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * Pages that show database data or depend on the signed-in user are rendered
 * on every request. List them here (a path and everything under it). Every
 * other page the build reaches by following links from "/" is prerendered to
 * static HTML at build time.
 */
const PER_REQUEST_ROUTES = ["/dashboard", "/account", "/admin"];

export default defineConfig({
  server: {
    // The preview is served through *.sandbox.easy-peasy.ai and *.e2b.app
    allowedHosts: true,
    // I file Vite hanno URL stabili: l'anteprima non deve conservare CSS
    // e asset di una revisione precedente nella cache del browser/CDN.
    headers: { "Cache-Control": "no-store", "Permissions-Policy": "microphone=*" },
    // Prepare pages and components before the first visit to the preview.
    warmup: {
      clientFiles: ["./src/routes/**/*.tsx", "./src/components/**/*.tsx"],
    },
  },
  // Bundle the UI libraries up front, so a page that uses one for the first
  // time doesn't make the dev server re-bundle and reload the preview.
  optimizeDeps: {
    include: [
      "@radix-ui/react-accordion",
      "@radix-ui/react-alert-dialog",
      "@radix-ui/react-avatar",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-collapsible",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-label",
      "@radix-ui/react-navigation-menu",
      "@radix-ui/react-popover",
      "@radix-ui/react-radio-group",
      "@radix-ui/react-scroll-area",
      "@radix-ui/react-select",
      "@radix-ui/react-separator",
      "@radix-ui/react-slot",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-toggle",
      "@radix-ui/react-tooltip",
      "better-auth/react",
      "class-variance-authority",
      "clsx",
      "lucide-react",
      "sonner",
      "tailwind-merge",
    ],
  },
  resolve: {
    tsconfigPaths: true,
    // Il riconoscimento usa solo WASM: la variante generale include un asset
    // jsep maggiore del limite Cloudflare. Aliasing anche per ink-on/core.
    alias: [{ find: /^onnxruntime-web$/, replacement: "onnxruntime-web/wasm" }],
  },
  environments: { ssr: { build: { minify: true, sourcemap: false } } },
  plugins: [
    {
      name: "permissions-policy-microphone",
      configureServer(server) {
        server.middlewares.use((_req, res, next) => {
          res.setHeader("Permissions-Policy", "microphone=*");
          next();
        });
      },
    },
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tailwindcss(),
    tanstackStart({
      prerender: {
        enabled: true,
        crawlLinks: true,
        failOnError: false,
        filter: ({ path }) =>
          !path.startsWith("/api/") &&
          // These need the visitor's address, which a build doesn't have.
          path !== "/sitemap.xml" &&
          path !== "/robots.txt" &&
          // A link such as /login?redirect=… is the same page as /login.
          !path.includes("?") &&
          !PER_REQUEST_ROUTES.some(
            route => path === route || path.startsWith(`${route}/`)
          ),
      },
    }),
    react(),
  ],
});
