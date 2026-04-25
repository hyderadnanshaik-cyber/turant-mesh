import { Link } from "@tanstack/react-router";
import { Radio, Wifi, WifiOff } from "lucide-react";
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
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-background font-sans">
      <header className="glass sticky top-0 z-40 px-6 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          {back ? (
            <Link
              to="/"
              className="-ml-2 flex items-center gap-1 rounded-full bg-secondary/80 px-4 py-1.5 text-xs font-black uppercase tracking-widest text-foreground transition-all active:scale-95"
            >
              ← Back
            </Link>
          ) : (
            <div className="flex items-center gap-3">
              <div className="relative">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-alert text-white shadow-lg shadow-alert/30">
                  <Radio className="h-5 w-5" strokeWidth={3} />
                </span>
                <div className="mesh-dot absolute -right-1 -top-1 border-2 border-background" />
              </div>
              <div>
                <h1 className="font-display text-xl font-black leading-none tracking-tighter">
                  TURANT
                </h1>
                <p className="text-[10px] font-black uppercase tracking-[0.25em] text-muted-foreground/60">
                  P2P Mesh Network
                </p>
              </div>
            </div>
          )}
          <div
            className={`flex items-center gap-2 rounded-2xl px-3 py-1.5 ring-1 transition-all ${
              online
                ? "bg-safe/5 ring-safe/20 text-safe"
                : "bg-secondary ring-border text-foreground"
            }`}
          >
            <div className={`h-1.5 w-1.5 rounded-full ${online ? "bg-safe animate-pulse" : "bg-muted-foreground"}`} />
            <span className="text-[10px] font-black uppercase tracking-widest">
              {online ? "Synced" : "Offline Node"}
            </span>
          </div>
        </div>
        {title && (
          <h2 className="mt-6 font-display text-3xl font-black tracking-tight text-foreground">{title}</h2>
        )}
      </header>

      <main className="flex-1 px-6 pb-32 pt-6">{children}</main>

      <BottomNav />
    </div>
  );
}
