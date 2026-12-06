/**
 * Uploads a file from the browser through /api/upload (signed-in visitors
 * only) and returns its public URL and key. Save both in your table.
 */
export async function uploadFile(
  file: File
): Promise<{ url: string; fileKey: string }> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/upload", { method: "POST", body: form });
  const body = (await res.json().catch(() => ({}))) as {
    url: string;
    fileKey: string;
    error?: string;
  };
  if (!res.ok) throw new Error(body.error || "The upload failed. Try again.");
  return { url: body.url, fileKey: body.fileKey };
}
