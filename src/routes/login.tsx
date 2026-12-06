import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { AccessibilityProvider } from "@/contexts/AccessibilityContext";
import { AccessibilityToolbar } from "@/components/AccessibilityToolbar";
import { BookOpen } from "lucide-react";
import { initHeightSync } from "@/lib/heightSync";

// Example sign-in / sign-up page: restyle it to match the site. Keep
// method="post" on the form and the Google sign-in effect.
export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: localPath(search.redirect),
  }),
  head: () => ({
    meta: [
      { title: "Accesso ai servizi IA | Calcolatrice metacognitiva per proporzioni" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Login,
});

/** Where to go after Google sign-in, kept while the visitor is at Google. */
const RETURN_TO = "login-return-to";

function Login() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => initHeightSync(), []);

  // auth.easy-peasy.site sends visitors back here with Google's tokens or an error.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const idToken = params.get("google_id_token");
    const accessToken = params.get("google_access_token") ?? undefined;
    const failure = params.get("error");
    if (!idToken && !failure) return;
    window.history.replaceState(null, "", "/login"); // drop the tokens from the address bar
    if (!idToken) return setError("Accesso con Google non riuscito. Riprova o usa l’email.");
    setBusy(true);
    authClient.signIn
      .social({ provider: "google", idToken: { token: idToken, accessToken } })
      .then(async result => {
        if (result.error) throw new Error(result.error.message);
        const to = localPath(sessionStorage.getItem(RETURN_TO)) ?? "/";
        sessionStorage.removeItem(RETURN_TO);
        await navigate({ to });
      })
      .catch((err: Error) => {
        setBusy(false);
        console.warn("Accesso Google non riuscito", err);
        setError("Accesso con Google non riuscito. Riprova o usa l’email.");
      });
  }, [navigate]);

  function continueWithGoogle() {
    sessionStorage.setItem(RETURN_TO, redirect ?? "/");
    const origin = encodeURIComponent(window.location.origin);
    window.location.assign(
      `https://auth.easy-peasy.site/authorize/google?app_origin=${origin}`
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    setBusy(true);
    setError("");
    const result =
      mode === "up"
        ? await authClient.signUp.email({
            email,
            password,
            name: String(form.get("name") || email.split("@")[0]),
          })
        : await authClient.signIn.email({ email, password });
    setBusy(false);
    if (result.error)
      return setError("Accesso o registrazione non riusciti. Controlla i dati e riprova.");
    await navigate({ to: redirect ?? "/" });
  }

  return (
    <AccessibilityProvider>
      <AccessibilityToolbar page={3} />
      <main className="clone-login-page">
      <div className="clone-login-card">
        <span className="clone-book" aria-hidden="true"><BookOpen size={24}/></span>
        <h1>{mode === "in" ? "ACCEDI AI SERVIZI IA" : "CREA UN ACCOUNT"}</h1>
        <p>Puoi svolgere le proporzioni senza accedere. L’accesso serve solo per i servizi IA.</p>
        <Button
          type="button"
          variant="outline"
          className="clone-login-google"
          disabled={busy}
          onClick={continueWithGoogle}
        >
          <GoogleIcon />
          CONTINUA CON GOOGLE
        </Button>
        <p className="clone-login-divider">OPPURE CON EMAIL</p>
        {/* method="post": a click before the page's JavaScript loads must never put the password in the URL */}
        <form method="post" onSubmit={onSubmit} className="grid gap-4">
          {mode === "up" && (
            <div className="grid gap-2">
              <Label htmlFor="name">Nome</Label>
              <Input id="name" name="name" autoComplete="name" />
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              minLength={8}
              required
            />
          </div>
          {error && <p className="clone-login-error" role="alert">{error}</p>}
          <Button type="submit" disabled={busy} className="clone-login-submit">
            {busy
              ? "ATTENDI…"
              : mode === "in"
                ? "ACCEDI"
                : "CREA ACCOUNT"}
          </Button>
        </form>
        <button
          type="button"
          className="clone-login-toggle"
          onClick={() => setMode(mode === "in" ? "up" : "in")}
        >
          {mode === "in"
            ? "Non hai un account? Creane uno"
            : "Hai già un account? Accedi"}
        </button>
        <a className="clone-login-back" href={redirect ?? "/"}>← TORNA ALL'ESERCIZIO</a>
      </div>
    </main>
    </AccessibilityProvider>
  );
}

/** Only paths on this site, so ?redirect= can't send visitors elsewhere. */
function localPath(value: unknown): string | undefined {
  return typeof value === "string" && /^\/(?![/\\])/.test(value)
    ? value
    : undefined;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09A6.6 6.6 0 0 1 5.49 12c0-.73.13-1.43.35-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}
