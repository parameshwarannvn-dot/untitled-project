"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FileCheck2,
  Copy,
  ScanLine,
  ShieldCheck,
  Search,
  BellRing,
  History,
  GitCompare,
  LogOut,
  Menu,
  X,
  Upload,
  Shield,
  Settings,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/originals", label: "Originals", icon: FileCheck2 },
  { href: "/duplicates", label: "Duplicates", icon: Copy },
  { href: "/scanner", label: "Scanner", icon: ScanLine },
  { href: "/verify", label: "Verification", icon: ShieldCheck },
  { href: "/search", label: "Smart Search", icon: Search },
  { href: "/versions", label: "Versions", icon: GitCompare },
  { href: "/expiry", label: "Expiry Alerts", icon: BellRing },
  { href: "/activity", label: "Activity Log", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_NAV = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/originals", label: "Originals", icon: FileCheck2 },
  { href: "/scanner", label: "Scan", icon: ScanLine },
  { href: "/duplicates", label: "Dupes", icon: Copy },
  { href: "/search", label: "Search", icon: Search },
];

export function AppShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user: { id: string; name: string; email: string; role: string };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const linkClass = (href: string) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
      pathname === href || pathname.startsWith(href + "/")
        ? "bg-primary/15 text-foreground shadow-[inset_0_0_0_1px_oklch(0.68_0.16_250/0.4)]"
        : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
    }`;

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border/70 bg-sidebar/90 px-4 py-5 backdrop-blur lg:flex">
        <Link href="/dashboard" className="mb-6 flex items-center gap-3 px-1">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-primary to-cyan-300 text-primary-foreground shadow-[0_8px_24px_-8px_oklch(0.68_0.16_250/0.9)]">
            <Shield className="h-5 w-5" />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold">DocuCheck</span>
            <span className="block text-[11px] text-muted-foreground">
              Duplicate &amp; Verification AI
            </span>
          </span>
        </Link>

        <nav className="flex flex-col gap-1">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className={linkClass(item.href)}>
              <item.icon className="h-[18px] w-[18px]" />
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="mt-auto space-y-3 border-t border-border/60 pt-4">
          <div className="px-1">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {user.email} · {user.role}
            </p>
          </div>
          <button
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
          >
            <LogOut className="h-[18px] w-[18px]" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-30 flex items-center gap-3 border-b border-border/70 bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
        <button
          onClick={() => setOpen((v) => !v)}
          aria-label="Open navigation"
          className="grid h-10 w-10 place-items-center rounded-xl border border-border/70"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <Link href="/dashboard" className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-cyan-300 text-primary-foreground">
            <Shield className="h-4 w-4" />
          </span>
          <span className="text-sm font-semibold">DocuCheck</span>
        </Link>
        <Link
          href="/scanner"
          className="ml-auto grid h-10 w-10 place-items-center rounded-xl bg-primary/20 text-primary dc-glow"
          aria-label="Scan a document"
        >
          <Upload className="h-5 w-5" />
        </Link>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 bg-background/80 backdrop-blur lg:hidden">
          <nav className="mt-16 space-y-1 px-4">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={linkClass(item.href)}
              >
                <item.icon className="h-[18px] w-[18px]" />
                {item.label}
              </Link>
            ))}
            <button
              onClick={logout}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground"
            >
              <LogOut className="h-[18px] w-[18px]" />
              Sign out ({user.name})
            </button>
          </nav>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 pb-28 pt-20 sm:px-6 lg:ml-64 lg:px-8 lg:pb-12 lg:pt-8">
        <div className="mx-auto w-full max-w-7xl">{children}</div>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around border-t border-border/70 bg-sidebar/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {MOBILE_NAV.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] ${
                active ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
