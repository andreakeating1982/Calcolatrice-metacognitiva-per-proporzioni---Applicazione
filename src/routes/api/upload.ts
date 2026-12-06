import { createFileRoute } from "@tanstack/react-router";
import { readSessionUser } from "@/lib/session.server";
import { isAllowedFileType, saveFile } from "@/lib/storage.server";

const MAX_BYTES = 25 * 1024 * 1024;

/**
 * POST /api/upload: a multipart form with a "file" field, answered with
 * `{ url, fileKey }`. Signed-in visitors only, because storage is paid for by
 * the app's owner. Call it with `uploadFile()` from `@/lib/upload`.
 */
export const Route = createFileRoute("/api/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await readSessionUser())) {
          return Response.json(
            { error: "Please sign in first." },
            { status: 401 }
          );
        }
        if (Number(request.headers.get("content-length")) > MAX_BYTES + 65536) {
          return Response.json(
            { error: "Files can be up to 25 MB." },
            { status: 413 }
          );
        }
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!(file instanceof File) || file.size === 0) {
          return Response.json({ error: "No file was sent." }, { status: 400 });
        }
        if (file.size > MAX_BYTES) {
          return Response.json(
            { error: "Files can be up to 25 MB." },
            { status: 413 }
          );
        }
        if (!isAllowedFileType(file.type)) {
          return Response.json(
            { error: "This type of file can't be uploaded." },
            { status: 415 }
          );
        }
        try {
          return Response.json(await saveFile(file));
        } catch (error) {
          console.error("Upload failed:", error);
          return Response.json(
            { error: "The upload failed. Try again." },
            { status: 500 }
          );
        }
      },
    },
  },
});
