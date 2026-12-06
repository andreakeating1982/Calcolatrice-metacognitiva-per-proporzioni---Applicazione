// Values the hosting adds next to the .env ones (worker-configuration.d.ts
// lists those). Not in .env, so `wrangler types` doesn't know them.
declare namespace Cloudflare {
  interface Env {
    /** Published app only: file storage limited to this app's folder (see storage.server.ts). */
    STORAGE?: R2Bucket;
  }
}
