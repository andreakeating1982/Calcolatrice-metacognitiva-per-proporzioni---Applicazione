import { getRequestHeaders } from "@tanstack/react-start/server";
import { auth } from "./auth.server";
import type { SessionUser } from "./session";

/** The signed-in user, or null. Use inside server functions and server routes. */
export async function readSessionUser(options?: { allowAnonymous?: boolean }): Promise<SessionUser | null> {
  if (!auth) return null;
  const session = await auth.api.getSession({ headers: getRequestHeaders() });
  if (!session) return null;
  // Le sessioni tecniche IA non conferiscono accesso a upload o altre route.
  if ((session.user as { isAnonymous?: boolean | null }).isAnonymous && !options?.allowAnonymous) return null;
  const { id, name, email, image } = session.user;
  const role = (session.user as { role?: string | null }).role ?? "user";
  return { id, name, email, image: image ?? null, role };
}

/** The signed-in user; throws when nobody is signed in. */
export async function requireUser(options?: { allowAnonymous?: boolean }): Promise<SessionUser> {
  const user = await readSessionUser(options);
  if (!user) throw new Error("Please sign in first.");
  return user;
}

/** The signed-in user with role "admin"; throws for everyone else. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") throw new Error("Only admins can do that.");
  return user;
}
