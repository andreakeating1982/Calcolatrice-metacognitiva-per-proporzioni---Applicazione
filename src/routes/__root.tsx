import type { ReactNode } from "react";
import {
  createRootRoute,
  HeadContent,
  Link,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
  headers: () => ({
    "Permissions-Policy": "microphone=*",
  }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Calcolatrice metacognitiva per proporzioni" },
      { name: "description", content: "Calcolatrice metacognitiva accessibile per risolvere proporzioni e problemi passo dopo passo, pensata per alleggerire il carico cognitivo di alunni con BES, DSA e disabilità intellettiva." },
    ],
    links: [
      { rel: "stylesheet", href: import.meta.env.DEV ? `${appCss}?v=proporzioni-v1-20261126` : appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  component: RootComponent,
  notFoundComponent: NotFound,
});

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  );
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="it">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}

function NotFound() {
  return (
    <main className="container py-24">
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p className="mt-2 text-muted-foreground">This page doesn't exist.</p>
      <Link to="/" className="mt-6 inline-block underline">
        Back to the home page
      </Link>
    </main>
  );
}
