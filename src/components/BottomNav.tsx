import { Link } from "@tanstack/react-router";
import { Home, PlusCircle, ScanLine, QrCode, Compass, Users } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";

const items = [
  { to: "/",         label: "Home",     icon: Home },
  { to: "/radar",    label: "Radar",    icon: Compass },
  { to: "/create",   label: "Signal",   icon: PlusCircle },
  { to: "/scan",     label: "Scan",     icon: ScanLine },
  { to: "/qr",       label: "QR",       icon: QrCode },
  { to: "/contacts", label: "SOS Book", icon: Users },
] as const;

export function BottomNav() {
  const { location } = useRouterState();

  return (
    <nav className="glass-nav fixed inset-x-4 bottom-5 z-50 rounded-[2rem] px-3 py-2.5 shadow-2xl">
      <ul className="grid grid-cols-6 gap-1">
        {items.map(({ to, label, icon: Icon }) => {
          const isActive = location.pathname === to;
          return (
            <li key={to}>
              <Link
                to={to}
                className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-2 transition-all duration-200 active:scale-90 ${
                  isActive ? "" : "opacity-50 hover:opacity-80"
                }`}
              >
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-300 ${
                    isActive
                      ? to === "/create"
                        ? "bg-destructive text-white glow-red scale-105"
                        : "bg-secondary text-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  <Icon className="h-5 w-5" strokeWidth={isActive ? 2.5 : 2} />
                </span>
                <span
                  className={`text-[8px] font-black uppercase tracking-wider ${
                    isActive ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
