import { createFileRoute, Link, useNavigate, useLocation } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { TypeBadge } from "@/components/TypeBadge";
import { formatExpiry, formatTimestamp, messageStore, useMessages } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { Clock, Calendar, QrCode, Trash2, Info, MapPin } from "lucide-react";

export const Route = createFileRoute("/message/$id")({
  head: ({ params }) => ({
    meta: [
      { title: "Message — TURANT" },
      { name: "description", content: `Details for TURANT message ${params.id}` },
    ],
  }),
  component: MessageDetail,
});

function MessageDetail() {
  const { id } = Route.useParams();
  const messages = useMessages();
  const msg = messages.find((m) => m.id === id);
  const navigate = useNavigate();
  const location = useLocation();
  const isDuplicate = location.hash === "duplicate";

  if (!msg) {
    return (
      <AppShell title="Not found" back>
        <div className="mt-10 text-center text-sm text-muted-foreground">
          This message no longer exists.
          <div className="mt-4">
            <Link to="/" className="rounded-xl bg-alert px-5 py-2.5 text-sm font-semibold text-alert-foreground">
              Back to feed
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const expired = msg.expiry - Date.now() <= 0;

  const remove = async () => {
    if (confirm("Delete this message?")) {
      await messageStore.remove(msg.id);
      navigate({ to: "/" });
    }
  };

  return (
    <AppShell back>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6"
      >
        {isDuplicate && (
          <div className="flex items-start gap-2 rounded-xl border border-info/30 bg-info-bg/40 p-3 text-xs text-info-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
            <span>Already in your feed — opened the existing copy instead of duplicating.</span>
          </div>
        )}

        <TypeBadge type={msg.type} size="md" />

        <p className="font-display text-2xl font-bold leading-tight tracking-tight text-foreground">
          {msg.content}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <InfoTile icon={Calendar} label="Sent" value={formatTimestamp(msg.timestamp)} />
          <InfoTile
            icon={Clock}
            label={expired ? "Status" : "Expires"}
            value={expired ? "Expired" : formatExpiry(msg.expiry).replace("expires in ", "")}
            danger={expired}
          />
        </div>

        {msg.lat !== undefined && msg.lon !== undefined && (
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              <MapPin className="h-3 w-3" />
              Location
            </div>
            {msg.locationName ? (
              <>
                <p className="text-base font-semibold text-foreground">{msg.locationName}</p>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                  {msg.lat.toFixed(6)}, {msg.lon.toFixed(6)}
                </p>
              </>
            ) : (
              <p className="font-mono text-sm font-medium text-foreground">
                {msg.lat.toFixed(6)}, {msg.lon.toFixed(6)}
              </p>
            )}
            <a
              href={`https://www.google.com/maps?q=${msg.lat},${msg.lon}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground underline underline-offset-2"
            >
              <MapPin className="h-3 w-3" />
              Open in Maps (when online)
            </a>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
          <p className="font-mono break-all">ID: {msg.id}</p>
          <p className="mt-1">
            Created {new Date(msg.timestamp).toLocaleString()} · Expires{" "}
            {new Date(msg.expiry).toLocaleString()}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Link
            to="/qr"
            search={{ id: msg.id }}
            className="flex items-center justify-center gap-2 rounded-2xl bg-foreground py-3 text-sm font-bold text-background transition active:scale-95"
          >
            <QrCode className="h-4 w-4" />
            Show QR
          </Link>
          <button
            onClick={remove}
            className="flex items-center justify-center gap-2 rounded-2xl border-2 border-destructive/30 bg-card py-3 text-sm font-semibold text-destructive transition active:scale-95"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      </motion.div>
    </AppShell>
  );
}

function InfoTile({
  icon: Icon,
  label,
  value,
  danger,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <p className={`mt-1 text-base font-semibold ${danger ? "text-destructive" : ""}`}>
        {value}
      </p>
    </div>
  );
}
