import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Clock, ChevronRight, MapPin, Trash2, AlertTriangle, Info, CheckCircle, Camera, Mic, UserCheck, Soup, Droplets, Home, Stethoscope, Zap, LayoutGrid } from "lucide-react";
import { formatExpiry, formatTimestamp, messageStore } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { useState } from "react";

const TYPE_CONFIG: Record<
  Message["type"],
  { label: string; icon: typeof AlertTriangle; accent: string; glow: string; badge: string }
> = {
  alert: {
    label: "Alert",
    icon: AlertTriangle,
    accent: "border-l-destructive",
    glow: "shadow-[0_0_0_1px_hsl(0,84%,60%,0.15)]",
    badge: "bg-destructive/15 text-destructive border-destructive/20",
  },
  info: {
    label: "Info",
    icon: Info,
    accent: "border-l-info",
    glow: "shadow-[0_0_0_1px_hsl(199,89%,50%,0.15)]",
    badge: "bg-info/15 text-info border-info/20",
  },
  safe: {
    label: "Safe Route",
    icon: CheckCircle,
    accent: "border-l-safe",
    glow: "shadow-[0_0_0_1px_hsl(142,69%,50%,0.15)]",
    badge: "bg-safe/15 text-safe border-safe/20",
  },
  ack: {
    label: "Response",
    icon: UserCheck,
    accent: "border-l-safe",
    glow: "shadow-[0_0_0_1px_hsl(142,69%,50%,0.15)]",
    badge: "bg-safe/15 text-safe border-safe/20",
  },
};

export function MessageCard({ msg, index = 0 }: { msg: Message; index?: number }) {
  const expired = msg.expiry - Date.now() <= 0;
  const [deleting, setDeleting] = useState(false);
  const cfg = TYPE_CONFIG[msg.type];
  
  const TypeIcon = msg.type === "info" && msg.category ? (() => {
    const cats = {
      general: LayoutGrid,
      food: Soup,
      water: Droplets,
      shelter: Home,
      medical: Stethoscope,
      power: Zap
    };
    return cats[msg.category] || cfg.icon;
  })() : cfg.icon;

  const label = msg.type === "info" && msg.category 
    ? msg.category.charAt(0).toUpperCase() + msg.category.slice(1)
    : cfg.label;

  const handleDelete = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDeleting(true);
    await messageStore.remove(msg.id);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{
        opacity: deleting ? 0 : 1,
        y: deleting ? -8 : 0,
        scale: deleting ? 0.96 : 1,
      }}
      transition={{ delay: index * 0.04, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
    >
      <Link
        to="/message/$id"
        params={{ id: msg.id }}
        className={`group relative flex flex-col overflow-hidden rounded-2xl border-l-[3px] bg-card px-4 py-4 transition-all duration-300 hover:-translate-y-0.5 hover:bg-card/80 ${cfg.accent} ${cfg.glow} border border-border/60`}
      >
        {/* Top row: badge + time + chevron */}
        <div className="flex items-center justify-between mb-3">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-black uppercase tracking-widest ${cfg.badge}`}>
            <TypeIcon className="h-2.5 w-2.5" strokeWidth={3} />
            {label}
          </span>
          <div className="flex items-center gap-2 text-[10px] font-bold text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span className={expired ? "text-destructive" : ""}>{formatExpiry(msg.expiry)}</span>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 transition-transform group-hover:translate-x-0.5" />
          </div>
        </div>

        {/* Content */}
        <p className="text-[15px] font-medium leading-snug text-foreground line-clamp-3">
          {msg.content}
        </p>

        {/* Bottom row: timestamp + location + evidence icons */}
        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground/60 font-medium">
            <span>{formatTimestamp(msg.timestamp)}</span>
            {msg.lat !== undefined && msg.lon !== undefined && (
              <span className="flex items-center gap-1 rounded-md bg-secondary/60 px-2 py-0.5 font-black uppercase tracking-wider text-muted-foreground">
                <MapPin className="h-2.5 w-2.5" />
                {msg.locationName ?? `${msg.lat.toFixed(4)}, ${msg.lon.toFixed(4)}`}
              </span>
            )}
          </div>
          
          <div className="flex items-center gap-2">
             {msg.imageData && (
               <div className="flex h-5 w-5 items-center justify-center rounded-lg bg-white/5 text-muted-foreground/50 border border-white/5">
                 <Camera className="h-3 w-3" />
               </div>
             )}
             {msg.audioData && (
                <div className="flex h-5 w-5 items-center justify-center rounded-lg bg-white/5 text-muted-foreground/50 border border-white/5">
                  <Mic className="h-3 w-3" />
                </div>
             )}
          </div>
        </div>

        {/* Delete button (revealed on hover) */}
        <button
          onClick={handleDelete}
          disabled={deleting}
          aria-label="Delete"
          className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-lg bg-secondary opacity-0 text-muted-foreground transition-all group-hover:opacity-100 hover:bg-destructive/20 hover:text-destructive active:scale-90"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </Link>
    </motion.div>
  );
}
