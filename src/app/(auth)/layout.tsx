import Link from "next/link";
import { Shield } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-primary to-cyan-300 text-primary-foreground shadow-[0_12px_40px_-10px_oklch(0.68_0.16_250/0.9)]">
            <Shield className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">DocuCheck</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Secure document vault with AI duplicate detection and verification
          </p>
        </div>
        {children}
        <p className="mt-6 text-center text-xs text-muted-foreground">
          <Link href="/login" className="hover:text-foreground">
            DocuCheck
          </Link>{" "}
          · Your documents stay private and are never exposed publicly.
        </p>
      </div>
    </div>
  );
}
