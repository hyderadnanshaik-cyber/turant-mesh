import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { MessageCard } from "@/components/MessageCard";
import { messageStore, useMessages, useOnlineStatus } from "@/lib/messages";
import { Database, Inbox, Plus, Trash2, WifiOff, Siren, Radio, Camera, Mic } from "lucide-react";
import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { encodeMessageForQR } from "@/lib/qr";
import QRCode from "qrcode";
import { MediaSOSCapture } from "@/components/MediaSOSCapture";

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
  const [showMediaSOS, setShowMediaSOS] = useState(false);
  const [sosSending, setSosSending] = useState(false);

  const handlePrune = async () => {
    setPruning(true);
    await messageStore.pruneExpired();
    setTimeout(() => setPruning(false), 400);
  };

  return (
    <AppShell title="Live Feed">
      {/* SOS Beacon — High Urgency Action Center */}
      <div className="gradient-danger mb-8 overflow-hidden rounded-[2.5rem] p-1 shadow-2xl premium-shadow">
        <div className="bg-background/10 backdrop-blur-md rounded-[2.25rem] p-6 text-white">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="absolute inset-0 bg-white/20 rounded-full animate-ping" />
                <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-destructive shadow-xl">
                  <Siren className="h-6 w-6" strokeWidth={3} />
                </div>
              </div>
              <div>
                <h3 className="font-display text-xl font-black leading-none tracking-tight">Active SOS</h3>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/70 mt-1">Status: Beacon Pulsing</p>
              </div>
            </div>
          </div>

          <p className="mb-6 text-sm font-medium leading-relaxed text-white/90">
            Emergency broadcast system for trapped or injured victims.
            <span className="block mt-1 font-black uppercase text-[10px] tracking-widest text-white/60">Offline Mesh Protocol v2.5</span>
          </p>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <button
              onClick={() => setShowMediaSOS(true)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-white/10 border border-white/20 py-3.5 text-xs font-black uppercase tracking-widest text-white hover:bg-white/20 transition-all active:scale-95"
            >
              <Camera className="h-4 w-4" /> Evidence
            </button>
            <button
              onClick={() => setShowMediaSOS(true)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-white/10 border border-white/20 py-3.5 text-xs font-black uppercase tracking-widest text-white hover:bg-white/20 transition-all active:scale-95"
            >
              <Mic className="h-4 w-4" /> Voice
            </button>
          </div>

          <button
            disabled={sosSending}
            onClick={async () => {
              setSosSending(true);
              try {
                const pos = await new Promise<GeolocationPosition>((res, rej) =>
                  navigator.geolocation.getCurrentPosition(res, rej, { timeout: 5000 })
                ).catch(() => null);

                const msg = await messageStore.add({
                  type: "alert",
                  content: "🚨 SOS EMERGENCY: LIFE-THREATENING. Need rescue at current coordinates.",
                  expiry: Date.now() + 24 * 3600_000,
                  lat: pos?.coords.latitude,
                  lon: pos?.coords.longitude,
                  locationName: pos ? "GPS Verified" : undefined,
                });

                if (navigator.share) {
                  const payload = encodeMessageForQR(msg);
                  const qrDataUrl = await QRCode.toDataURL(payload, { width: 600, margin: 1 });
                  const parts = qrDataUrl.split(",");
                  const bytes = atob(parts[1]);
                  const arr = new Uint8Array(bytes.length);
                  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
                  const file = new File([arr], "sos-beacon.png", { type: "image/png" });
                  
                  await navigator.share({
                    title: "🚨 SOS EMERGENCY",
                    text: `URGENT DISTRESS: Mesh Beacon Active at ${pos?.coords.latitude?.toFixed(5) ?? "unknown"}.`,
                    files: [file],
                  }).catch(console.warn);
                }
              } finally {
                setSosSending(false);
              }
            }}
            className="group flex w-full items-center justify-center gap-3 rounded-2xl bg-white py-4 text-sm font-black uppercase tracking-widest text-destructive shadow-2xl transition-all active:scale-95 disabled:opacity-60"
          >
            {sosSending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <><Radio className="h-5 w-5 animate-pulse" strokeWidth={3} /> Quick SOS</>
            )}
          </button>
        </div>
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

      {/* Media SOS Modal */}
      <AnimatePresence>
        {showMediaSOS && (
          <MediaSOSCapture
            onClose={() => setShowMediaSOS(false)}
            onCapture={async ({ imageDataUrl, audioBlob }) => {
              // 1. Get GPS (best-effort)
              const pos = await new Promise<GeolocationPosition>((res, rej) =>
                navigator.geolocation.getCurrentPosition(res, rej, { timeout: 4000 })
              ).catch(() => null);

              // 2. Save to local IndexedDB for the user's records
              const contentParts = ["🚨 SOS EMERGENCY: Need immediate assistance."];
              if (imageDataUrl) contentParts.push("Photo evidence attached.");
              if (audioBlob)    contentParts.push("Voice memo attached.");
              
              await messageStore.add({
                type: "alert",
                content: contentParts.join(" "),
                expiry: Date.now() + 24 * 3600_000,
                lat: pos?.coords.latitude,
                lon: pos?.coords.longitude,
                locationName: pos ? "GPS Acquired" : undefined,
              });
            }}
          />
        )}
      </AnimatePresence>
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
