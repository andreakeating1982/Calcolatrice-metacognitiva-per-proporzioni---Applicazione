/**
 * The address visitors use for this site, such as
 * "https://cafe-lume.easy-peasy.site" or a custom domain.
 *
 * Use it for every absolute URL (sitemap, canonical links, links in emails).
 * Never use `request.url` for those: behind our proxies it holds an internal
 * address. In the sandbox preview it is `http://3000-<id>.e2b.app`, while
 * visitors open `https://3000-<id>.sandbox.easy-peasy.ai`.
 */
export function siteOrigin(request: Request): string {
  return siteOrigins(request)[0];
}

/**
 * Every origin this site answers on for this request: the public one first.
 * Sign-in trusts exactly these (see `trustedOrigins` in `auth.server.ts`).
 */
export function siteOrigins(request: Request): string[] {
  const url = new URL(request.url);
  const forwardedHost = firstValue(request.headers.get("x-forwarded-host"));
  const host =
    forwardedHost && HOST.test(forwardedHost) ? forwardedHost : url.host;

  // The sandbox preview reaches the dev server as <port>-<id>.e2b.app.
  const preview = host.match(SANDBOX_HOST);
  if (preview) {
    const id = preview[1].toLowerCase();
    return [`https://${id}.sandbox.easy-peasy.ai`, `https://${id}.e2b.app`];
  }

  const forwardedProto = firstValue(request.headers.get("x-forwarded-proto"));
  const protocol =
    forwardedProto === "https" || forwardedProto === "http"
      ? forwardedProto
      : url.protocol.slice(0, -1);
  return [`${protocol}://${host}`];
}

const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/i;
const SANDBOX_HOST = /^(\d+-[a-z0-9]+)\.e2b\.app$/i;

function firstValue(header: string | null): string | undefined {
  return header?.split(",")[0]?.trim() || undefined;
}
