import { AwsClient } from "aws4fetch";
import { env } from "cloudflare:workers";

/**
 * Server-only. Files people upload, kept in Easy-Peasy.AI's file storage
 * under this app's folder. Anyone with a file's `url` can open it, so this
 * isn't a place for private documents.
 *
 * - Published app: the `STORAGE` binding, which reaches only this app's folder.
 * - Sandbox preview: the S3 API with the STORAGE_* keys from .env.
 *
 * Both write the same keys and URLs, so a file uploaded in the preview still
 * works after publishing (the preview and the published app share the
 * database, and with it the saved URLs).
 */

export type SavedFile = { url: string; fileKey: string };

/**
 * Types browsers only display, never run. HTML and SVG can carry scripts, so
 * they stay out: add a type here only when it can't.
 */
const ALLOWED_TYPES = [
  /^image\/(png|jpeg|gif|webp|avif)$/,
  /^(audio|video)\/[\w.+-]+$/,
  /^application\/pdf$/,
  /^text\/(plain|csv)$/,
];

export function isAllowedFileType(type: string) {
  const mime = type.split(";")[0].trim().toLowerCase(); // "text/plain;charset=utf-8"
  return ALLOWED_TYPES.some(pattern => pattern.test(mime));
}

/** Saves a file and returns its public URL and the key to delete it by. */
export async function saveFile(
  file: Blob,
  options: { name?: string; folder?: string } = {}
): Promise<SavedFile> {
  if (!isAllowedFileType(file.type)) {
    throw new Error(
      `Files of type "${file.type || "unknown"}" can't be uploaded.`
    );
  }
  const name = options.name ?? (file instanceof File ? file.name : "file");
  const safeName = name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-80);
  const folder = (options.folder ?? "uploads").replace(/[^a-zA-Z0-9_-]/g, "-");
  const fileKey = `${keyPrefix()}/${folder}/${crypto.randomUUID()}-${safeName}`;
  const body = await file.arrayBuffer();

  if (env.STORAGE) {
    await env.STORAGE.put(fileKey, body, {
      httpMetadata: { contentType: file.type },
    });
  } else {
    const res = await s3().fetch(objectUrl(fileKey), {
      method: "PUT",
      body,
      headers: { "Content-Type": file.type },
    });
    if (!res.ok) throw new Error(`Storage answered ${res.status}`);
  }
  return { url: `${env.STORAGE_PUBLIC_URL}/${fileKey}`, fileKey };
}

/**
 * Deletes a saved file. Check first that the file belongs to the signed-in
 * user (keep `fileKey` in your table next to its owner).
 */
export async function deleteFile(fileKey: string): Promise<void> {
  if (!fileKey.startsWith(`${keyPrefix()}/`) || fileKey.includes("..")) {
    throw new Error("That file doesn't belong to this app.");
  }
  if (env.STORAGE) return env.STORAGE.delete(fileKey);
  const res = await s3().fetch(objectUrl(fileKey), { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Storage answered ${res.status}`);
  }
}

function keyPrefix() {
  if (!env.STORAGE_KEY_PREFIX || !env.STORAGE_PUBLIC_URL) {
    throw new Error("File storage isn't set up for this app.");
  }
  return env.STORAGE_KEY_PREFIX;
}

function s3() {
  if (!env.STORAGE_ACCESS_KEY_ID || !env.STORAGE_SECRET_ACCESS_KEY) {
    throw new Error("File storage isn't set up for this app.");
  }
  return new AwsClient({
    accessKeyId: env.STORAGE_ACCESS_KEY_ID,
    secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
  });
}

function objectUrl(fileKey: string) {
  const path = fileKey.split("/").map(encodeURIComponent).join("/");
  return `${env.STORAGE_ENDPOINT}/${env.STORAGE_BUCKET}/${path}`;
}
