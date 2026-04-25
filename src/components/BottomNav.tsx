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
    <nav className="glass fixed inset-x-4 bottom-6 z-50 rounded-[2rem] border border-white/20 shadow-2xl premium-shadow">
      <ul className="grid grid-cols-5 px-3 py-3">
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              activeOptions={{ exact: true }}
              className="group flex flex-col items-center gap-1.5 transition-all active:scale-90"
            >
              {({ isActive }) => (
                <>
                  <span className={`flex h-10 w-10 items-center justify-center rounded-2xl transition-all duration-300 ${
                    isActive 
                      ? (to === "/create" ? "bg-alert text-white shadow-lg shadow-alert/30" : "bg-primary text-white") 
                      : "bg-transparent text-muted-foreground hover:bg-secondary/50"
                  }`}>
                    <Icon className="h-5 w-5" strokeWidth={isActive ? 3 : 2} />
                  </span>
                  <span className={`text-[8px] font-black uppercase tracking-widest transition-all ${
                    isActive ? "text-foreground opacity-100" : "text-muted-foreground opacity-60"
                  }`}>
                    {label}
                  </span>
                </>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
