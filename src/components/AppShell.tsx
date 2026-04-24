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
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          {back ? (
            <Link
              to="/"
              className="-ml-2 rounded-lg px-2 py-1 text-sm font-medium text-muted-foreground"
            >
              ← Back
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-alert text-alert-foreground">
                <Radio className="h-4 w-4" strokeWidth={2.5} />
              </span>
              <div>
                <h1 className="font-display text-lg font-bold leading-none tracking-tight">
                  TURANT
                </h1>
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                  Offline Comms
                </p>
              </div>
            </div>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${
              online
                ? "bg-safe/15 text-safe"
                : "bg-secondary text-secondary-foreground"
            }`}
            title={online ? "Network available" : "No network — fully offline"}
          >
            {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {online ? "Online" : "Offline"}
          </span>
        </div>
        {title && (
          <h2 className="mt-3 font-display text-2xl font-bold tracking-tight">{title}</h2>
        )}
      </header>

      <main className="flex-1 px-4 pb-28 pt-4">{children}</main>

      <BottomNav />
    </div>
  );
}
