import { Link } from "@tanstack/react-router";
import { Radio } from "lucide-react";
import { BottomNav } from "./BottomNav";
import { useOnlineStatus } from "@/lib/messages";

export function AppShell({
  children,
  title,
  back,
}: {
  children: React.ReactNode;
  title?: string;
  back?: boolean;
}) {
  const online = useOnlineStatus();

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-background text-foreground">
      {/* ── Header ── */}
      <header className="glass sticky top-0 z-40 px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          {back ? (
            <Link
              to="/"
              className="flex items-center gap-2 rounded-full border border-border bg-secondary px-4 py-2 text-[11px] font-black uppercase tracking-widest text-foreground transition-all active:scale-95"
            >
              ← Back
            </Link>
          ) : (
            <div className="flex items-center gap-3">
              {/* Logo */}
              <div className="relative">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-destructive text-white glow-red">
                  <Radio className="h-5 w-5" strokeWidth={3} />
                </div>
                {/* Pulsing mesh dot */}
                <span className="mesh-dot absolute -right-1 -top-1 border-2 border-background" />
              </div>
              <div>
                <h1 className="font-display text-xl font-black tracking-tighter text-foreground leading-none">
                  TURANT
                </h1>
                <p className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground leading-tight mt-0.5">
                  Offline Mesh · P2P
                </p>
              </div>
            </div>
          )}

          {/* Online / Offline badge */}
          <div
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 border text-[10px] font-black uppercase tracking-widest transition-all ${
              online
                ? "border-safe/30 bg-safe/10 text-safe"
                : "border-border bg-secondary text-muted-foreground"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-safe animate-pulse" : "bg-muted-foreground/60"}`} />
            {online ? "Online" : "Offline"}
          </div>
        </div>

        {title && (
          <div className="mt-6">
            <h2 className="font-display text-4xl font-black tracking-tighter text-foreground">{title}</h2>
            {/* Thin decorative accent line */}
            <div className="mt-2 h-0.5 w-12 rounded-full bg-destructive" />
          </div>
        )}
      </header>

      <main className="flex-1 px-5 pb-36 pt-6">{children}</main>

      <BottomNav />
    </div>
  );
}
