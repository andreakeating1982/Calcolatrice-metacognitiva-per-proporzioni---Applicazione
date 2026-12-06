import { createFileRoute } from "@tanstack/react-router";
import { siteOrigin } from "@/lib/origin";

// /robots.txt: a route rather than a file in public/, because the sitemap
// line needs the site's full address.
export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: ({ request }) =>
        new Response(
          `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${siteOrigin(request)}/sitemap.xml\n`,
          { headers: { "Content-Type": "text/plain; charset=utf-8" } }
        ),
    },
  },
});
