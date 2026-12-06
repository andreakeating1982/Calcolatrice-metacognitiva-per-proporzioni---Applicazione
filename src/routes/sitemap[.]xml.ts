import { createFileRoute } from "@tanstack/react-router";
import { siteOrigin } from "@/lib/origin";

/**
 * /sitemap.xml for search engines. List every public page here, and add pages
 * that come from the database (blog posts, listings) with a query below.
 */
const STATIC_PAGES = ["/"];

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = siteOrigin(request);
        const paths = [...STATIC_PAGES];
        // Pages from the database, for example (import db from "@/lib/db.server"):
        // const rows = await db.select({ slug: posts.slug }).from(posts);
        // paths.push(...rows.map(row => `/blog/${row.slug}`));
        const urls = paths
          .map(path => `  <url><loc>${escapeXml(origin + path)}</loc></url>`)
          .join("\n");
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
          { headers: { "Content-Type": "application/xml; charset=utf-8" } }
        );
      },
    },
  },
});

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
