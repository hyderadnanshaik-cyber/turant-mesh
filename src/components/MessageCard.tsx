import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Clock, ChevronRight } from "lucide-react";
import { TypeBadge } from "./TypeBadge";
import { formatExpiry, formatTimestamp } from "@/lib/messages";
import type { Message } from "@/lib/db";

const ACCENT: Record<Message["type"], string> = {
  alert: "before:bg-alert",
  info: "before:bg-info",
  safe: "before:bg-safe",
};

export function MessageCard({ msg, index = 0 }: { msg: Message; index?: number }) {
  const expired = msg.expiry - Date.now() <= 0;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.25, ease: "easeOut" }}
    >
      <Link
        to="/message/$id"
        params={{ id: msg.id }}
        className={`relative block overflow-hidden rounded-2xl border bg-card p-4 pl-5 shadow-sm transition active:scale-[0.99] hover:shadow-md before:absolute before:inset-y-0 before:left-0 before:w-1.5 ${ACCENT[msg.type]}`}
      >
        <div className="flex items-start justify-between gap-3">
          <TypeBadge type={msg.type} />
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </div>
        <p className="mt-3 text-[15px] leading-snug text-card-foreground line-clamp-3">
          {msg.content}
        </p>
        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span>{formatTimestamp(msg.timestamp)}</span>
          <span className={`inline-flex items-center gap-1 ${expired ? "text-destructive" : ""}`}>
            <Clock className="h-3 w-3" />
            {formatExpiry(msg.expiry)}
          </span>
        </div>
      </Link>
    </motion.div>
  );
}
