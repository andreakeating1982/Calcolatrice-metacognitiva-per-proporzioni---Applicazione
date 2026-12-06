import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth.server";

// Better Auth's endpoints (sign-in, sign-up, sign-out, session). Don't change this file.
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});

function handle(request: Request) {
  if (!auth) {
    return Response.json(
      { message: "Sign-in isn't set up: this app has no database." },
      { status: 503 }
    );
  }
  return auth.handler(request);
}
