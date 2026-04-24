import { Link } from "@tanstack/react-router";
import { Home, PlusSquare, ScanLine, QrCode, Compass } from "lucide-react";

const items = [
  { to: "/", label: "Home", icon: Home },
  { to: "/radar", label: "Radar", icon: Compass },
  { to: "/create", label: "Create", icon: PlusSquare },
  { to: "/scan", label: "Scan", icon: ScanLine },
  { to: "/qr", label: "QR", icon: QrCode },
] as const;

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background">
      <ul className="mx-auto grid max-w-md grid-cols-5 px-2 pb-[env(safe-area-inset-bottom)] pt-1.5">
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              activeOptions={{ exact: true }}
              activeProps={{ className: "text-alert" }}
              inactiveProps={{ className: "text-muted-foreground" }}
              className="group flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[10px] font-semibold uppercase tracking-wider transition"
            >
              {({ isActive }) => (
                <>
                  <span className={`relative flex h-7 w-7 items-center justify-center rounded-lg transition ${isActive ? "bg-alert/10" : ""}`}>
                    <Icon className="h-5 w-5" strokeWidth={isActive ? 2.5 : 2} />
                  </span>
                  {label}
                </>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
