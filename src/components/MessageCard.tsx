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
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: deleting ? 0 : 1, y: deleting ? -8 : 0, height: deleting ? 0 : "auto" }}
      transition={{ delay: index * 0.04, duration: 0.25, ease: "easeOut" }}
    >
      <div
        className={`relative block overflow-hidden rounded-2xl border bg-card p-4 pl-5 shadow-sm transition hover:shadow-md before:absolute before:inset-y-0 before:left-0 before:w-1.5 ${ACCENT[msg.type]}`}
      >
        <Link
          to="/message/$id"
          params={{ id: msg.id }}
          className="block"
        >
          <div className="flex items-start justify-between gap-3">
            <TypeBadge type={msg.type} />
            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
          </div>
          <p className="mt-3 text-[15px] leading-snug text-card-foreground line-clamp-3">
            {msg.content}
          </p>
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>{formatTimestamp(msg.timestamp)}</span>
              {(msg.lat !== undefined && msg.lon !== undefined) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground max-w-[160px] truncate">
                  <MapPin className="h-2.5 w-2.5 shrink-0" />
                  {msg.locationName
                    ? msg.locationName
                    : `${msg.lat.toFixed(4)}, ${msg.lon.toFixed(4)}`}
                </span>
              )}
            </div>
            <span className={`inline-flex items-center gap-1 ${expired ? "text-destructive" : ""}`}>
              <Clock className="h-3 w-3" />
              {formatExpiry(msg.expiry)}
            </span>
          </div>
        </Link>

        {/* Delete button — always visible on mobile */}
        <button
          onClick={handleDelete}
          disabled={deleting}
          aria-label="Delete message"
          className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-destructive/10 text-destructive transition hover:bg-destructive/20 active:scale-95 disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
