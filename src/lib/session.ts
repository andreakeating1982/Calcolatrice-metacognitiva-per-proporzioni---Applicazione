import { createServerFn } from "@tanstack/react-start";
import { readSessionUser } from "./session.server";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: string;
};

/**
 * The signed-in user, or null. A server function, so routes (`beforeLoad`,
 * loaders) and components can call it. Inside server code, use
 * `readSessionUser()` / `requireUser()` from `@/lib/session.server`.
 */
export const getCurrentUser = createServerFn({ method: "GET" }).handler(() =>
  readSessionUser()
);
