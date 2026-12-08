"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, LogIn, UserPlus } from "lucide-react";
import { api } from "@/lib/api-client";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const body =
        mode === "login" ? { email, password } : { email, name, password };
      await api(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(body) });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  const isLogin = mode === "login";

  return (
    <form
      onSubmit={submit}
      className="dc-panel dc-glow space-y-4 p-6 sm:p-7"
      noValidate
    >
      <div>
        <h2 className="text-lg font-semibold">
          {isLogin ? "Sign in to your vault" : "Create your account"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {isLogin
            ? "Access your documents, scans and activity log."
            : "Register to start storing and verifying documents."}
        </p>
      </div>

      {!isLogin && (
        <div className="space-y-1.5">
          <label htmlFor="name" className="text-sm font-medium">
            Full name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Aisha Rahman"
            className="h-11 w-full rounded-xl border border-input bg-background/60 px-3 text-base outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium">
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="h-11 w-full rounded-xl border border-input bg-background/60 px-3 text-base outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={isLogin ? "current-password" : "new-password"}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={isLogin ? "••••••••" : "At least 8 characters"}
          className="h-11 w-full rounded-xl border border-input bg-background/60 px-3 text-base outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
        {!isLogin && (
          <p className="text-xs text-muted-foreground">
            Use at least 8 characters.
          </p>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Please wait…
          </>
        ) : isLogin ? (
          <>
            <LogIn className="h-4 w-4" /> Sign in
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" /> Create account
          </>
        )}
      </button>

      <p className="text-center text-sm text-muted-foreground">
        {isLogin ? "No account yet? " : "Already registered? "}
        <Link
          href={isLogin ? "/register" : "/login"}
          className="font-medium text-primary hover:underline"
        >
          {isLogin ? "Create one" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}
