"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Save, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api-client";

interface Props {
  user: { id: string; name: string; email: string; role: string; created_at?: string };
}

export function SettingsView({ user }: Props) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });
      toast.success("Profile updated");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update your profile");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match");
      return;
    }
    if (newPassword.length < 8) {
      setError("The new password must be at least 8 characters");
      return;
    }
    setBusy(true);
    try {
      await api("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      toast.success("Password changed");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not change your password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your account and connect the DocuCheck mobile app to this server.
        </p>
      </header>

      {error && (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="dc-panel p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <UserRound className="h-4 w-4 text-primary" /> Account
          </h2>
          <dl className="mb-4 space-y-1.5 text-xs">
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">Email</dt>
              <dd className="break-all">{user.email}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">Role</dt>
              <dd className="capitalize">{user.role}</dd>
            </div>
          </dl>
          <form onSubmit={saveName} className="space-y-3">
            <label className="block text-xs font-medium text-muted-foreground">
              Display name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                className="mt-1 h-11 w-full rounded-xl border border-input bg-background/60 px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !name.trim() || name.trim() === user.name}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save name
            </button>
          </form>
        </section>

        <section className="dc-panel p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4 text-primary" /> Change password
          </h2>
          <form onSubmit={changePassword} className="space-y-3">
            <label className="block text-xs font-medium text-muted-foreground">
              Current password
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="mt-1 h-11 w-full rounded-xl border border-input bg-background/60 px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              New password
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                className="mt-1 h-11 w-full rounded-xl border border-input bg-background/60 px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Confirm new password
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                className="mt-1 h-11 w-full rounded-xl border border-input bg-background/60 px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !currentPassword || !newPassword}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium hover:border-primary/60 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Update password
            </button>
          </form>
        </section>
      </div>

      <section className="dc-panel p-4">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Smartphone className="h-4 w-4 text-primary" /> Mobile app connection
        </h2>
        <p className="text-xs leading-relaxed text-muted-foreground">
          In the DocuCheck mobile app, open <b>Settings → Server address</b> and
          enter this server&apos;s address. On a phone connected to the same Wi-Fi
          as your laptop use <code className="rounded bg-background/60 px-1">http://YOUR-LAPTOP-IP:4000</code>{" "}
          (for the Android emulator use <code className="rounded bg-background/60 px-1">http://10.0.2.2:4000</code>).
          Sign in with the same account you use here — documents uploaded on
          either device appear on both.
        </p>
      </section>
    </div>
  );
}
