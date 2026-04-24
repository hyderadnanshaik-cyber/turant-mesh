import { TYPE_META, type MessageType } from "@/lib/messages";
import { AlertTriangle, Info, Route } from "lucide-react";

const ICONS = {
  alert: AlertTriangle,
  info: Info,
  safe: Route,
} as const;

const STYLES: Record<MessageType, string> = {
  alert: "bg-alert text-alert-foreground",
  info: "bg-info text-info-foreground",
  safe: "bg-safe text-safe-foreground",
};

export function TypeBadge({ type, size = "sm" }: { type: MessageType; size?: "sm" | "md" }) {
  const Icon = ICONS[type];
  const meta = TYPE_META[type];
  const sizing = size === "md" ? "px-3 py-1.5 text-sm" : "px-2.5 py-1 text-xs";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold uppercase tracking-wider ${STYLES[type]} ${sizing}`}
    >
      <Icon className={size === "md" ? "h-4 w-4" : "h-3 w-3"} strokeWidth={2.5} />
      {meta.label}
    </span>
  );
}
