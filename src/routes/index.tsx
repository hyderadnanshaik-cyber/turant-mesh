import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { MessageCard } from "@/components/MessageCard";
import { messageStore, useMessages, useOnlineStatus } from "@/lib/messages";
import { Database, Inbox, Plus, Trash2, WifiOff, Siren, Radio, Navigation } from "lucide-react";
import { useState } from "react";
import { encodeMessageForQR } from "@/lib/qr";
import QRCode from "qrcode";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TURANT — Live Feed" },
      { name: "description", content: "Latest emergency alerts, info, and safe routes shared on your local mesh." },
    ],
  }),
  component: Index,
});

function Index() {
  const messages = useMessages();
  const online = useOnlineStatus();
  const active = messages.filter((m) => m.expiry > Date.now());
  const expired = messages.filter((m) => m.expiry <= Date.now());
  const [pruning, setPruning] = useState(false);

  const handlePrune = async () => {
    setPruning(true);
    await messageStore.pruneExpired();
    setTimeout(() => setPruning(false), 400);
  };

  return (
    <AppShell title="Live Feed">
      {/* SOS Beacon Rapid Action */}
      <div className="mb-6 overflow-hidden rounded-3xl border border-destructive/20 bg-destructive/5 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-destructive/10">
              <Siren className="h-4 w-4 text-destructive animate-pulse" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground leading-tight">SOS Beacon</h3>
              <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Trapped or injured?</p>
            </div>
          </div>
          <div className="flex h-2 w-2 rounded-full bg-destructive animate-ping" />
        </div>
        <p className="mb-4 text-xs text-muted-foreground leading-relaxed">
          Broadcast your location to nearby rescuers. <strong>Zero signal required.</strong>
        </p>
        <button 
          onClick={async () => {
             // Quick SOS Logic
             const pos = await new Promise<GeolocationPosition>((res, rej) => {
               navigator.geolocation.getCurrentPosition(res, rej, { timeout: 5000 });
             }).catch(() => null);

             const msg = await messageStore.add({
                type: 'alert',
                content: "🚨 SOS EMERGENCY: Life-threating situation. Need immediate assistance.",
                expiry: Date.now() + 24 * 3600_000,
                lat: pos?.coords.latitude,
                lon: pos?.coords.longitude,
                locationName: "Immediate Proximity"
             });

             if (navigator.share) {
                const payload = encodeMessageForQR(msg);
                const qrDataUrl = await QRCode.toDataURL(payload, { width: 600, margin: 1 });
                const res = await fetch(qrDataUrl);
                const blob = await res.blob();
                const file = new File([blob], "sos-distress.png", { type: "image/png" });
                navigator.share({
                   title: "SOS DISTRESS SIGNAL",
                   text: `[URGENT] SOS Emergency at ${pos?.coords.latitude.toFixed(5)}, ${pos?.coords.longitude.toFixed(5)}`,
                   files: [file]
                }).catch(console.warn);
             }
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive py-3 text-sm font-bold text-destructive-foreground shadow-lg shadow-destructive/30 transition active:scale-95"
        >
          <Radio className="h-4 w-4" />
          Broadcast SOS Signal
        </button>
      </div>

      <p className="-mt-1 mb-4 text-sm text-muted-foreground">
        {active.length} active {active.length === 1 ? "message" : "messages"} on your local mesh.
      </p>

      {!online && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
          <WifiOff className="h-3.5 w-3.5 text-alert" />
          <span>
            Working fully offline. Messages stay on this device and sync via QR.
          </span>
        </div>
      )}

      {messages.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-3">
          {active.map((m, i) => (
            <MessageCard key={m.id} msg={m} index={i} />
          ))}
          {expired.length > 0 && (
            <>
              <div className="flex items-center justify-between pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Expired ({expired.length})
                </h3>
                <button
                  onClick={handlePrune}
                  disabled={pruning}
                  className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground transition active:scale-95 disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  {pruning ? "Cleared" : "Clear"}
                </button>
              </div>
              <div className="space-y-3 opacity-60">
                {expired.map((m, i) => (
                  <MessageCard key={m.id} msg={m} index={i} />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="mt-6 flex items-center justify-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        <Database className="h-3 w-3" />
        Stored locally · {messages.length} total
      </div>

      <Link
        to="/create"
        className="fixed bottom-24 right-1/2 z-40 flex translate-x-[min(13rem,50vw-1.5rem)] items-center gap-2 rounded-full bg-alert px-5 py-3 text-sm font-bold text-alert-foreground shadow-lg shadow-alert/30 transition active:scale-95"
      >
        <Plus className="h-4 w-4" strokeWidth={3} />
        Broadcast
      </Link>
    </AppShell>
  );
}

function EmptyState() {
  return (
    <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary">
        <Inbox className="h-6 w-6 text-muted-foreground" />
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold">No messages yet</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Broadcast an alert or scan a nearby QR code to get started.
      </p>
    </div>
  );
}
