import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Clock, ChevronRight, MapPin, Trash2 } from "lucide-react";
import { TypeBadge } from "./TypeBadge";
import { formatExpiry, formatTimestamp, messageStore } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { useState } from "react";

const ACCENT: Record<Message["type"], string> = {
  alert: "before:bg-alert",
  info: "before:bg-info",
  safe: "before:bg-safe",
};

export function MessageCard({ msg, index = 0 }: { msg: Message; index?: number }) {
  const expired = msg.expiry - Date.now() <= 0;
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDeleting(true);
    await messageStore.remove(msg.id);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: deleting ? 0 : 1, y: deleting ? -10 : 0, scale: deleting ? 0.95 : 1 }}
      transition={{ delay: index * 0.03, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
    >
      <div
        className="group relative block overflow-hidden rounded-[2rem] border border-border bg-card p-5 shadow-sm transition-all duration-300 hover:shadow-xl hover:shadow-primary/5 hover:-translate-y-1 active:scale-[0.98]"
      >
        <Link
          to="/message/$id"
          params={{ id: msg.id }}
          className="block"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className={`h-2 w-2 rounded-full ${ACCENT[msg.type].replace("before:", "")}`} />
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/80">
                {msg.type} Signal
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">
              <Clock className="h-3 w-3" />
              {formatExpiry(msg.expiry)}
            </div>
          </div>

          <p className="text-[17px] font-medium leading-tight text-foreground tracking-tight line-clamp-3">
            {msg.content}
          </p>

          <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
            <div className="flex items-center gap-3">
              <div className="text-[10px] font-bold text-muted-foreground">
                {formatTimestamp(msg.timestamp)}
              </div>
              {(msg.lat !== undefined && msg.lon !== undefined) && (
                <div className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-[9px] font-black uppercase tracking-widest text-foreground/70">
                  <MapPin className="h-2.5 w-2.5" />
                  {msg.locationName || "Local Node"}
                </div>
              )}
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground/40 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>

        <button
          onClick={handleDelete}
          disabled={deleting}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl bg-secondary text-muted-foreground opacity-0 transition-all group-hover:opacity-100 hover:bg-destructive hover:text-white active:scale-95"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </motion.div>
  );
}
