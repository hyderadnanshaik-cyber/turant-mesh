import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { MessageCard } from "@/components/MessageCard";
import { messageStore, useMessages, useOnlineStatus } from "@/lib/messages";
import { Database, Inbox, Plus, Trash2, WifiOff, Siren, Radio, Camera, Mic, Loader2 } from "lucide-react";
import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { encodeMessageForQR } from "@/lib/qr";
import QRCode from "qrcode";
import { MediaSOSCapture } from "@/components/MediaSOSCapture";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TURANT — Live Mesh Feed" },
      { name: "description", content: "Crisis communications on a local P2P mesh network." },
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
        <div className="bg-black/10 backdrop-blur-md rounded-[2.25rem] p-6 text-white">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-destructive shadow-xl">
                  <Siren className="h-6 w-6" strokeWidth={3} />
                </div>
                <div className="absolute inset-0 bg-white/30 rounded-2xl animate-ping -z-10" />
              </div>
              <div>
                <h3 className="font-display text-xl font-black leading-none tracking-tight">Active SOS</h3>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/70 mt-1">Status: Beacon Pulsing</p>
              </div>
            </div>
          </div>

          <p className="mb-6 text-sm font-medium leading-relaxed text-white/90">
            P2P emergency broadcast for trapped or injured victims.
            <span className="block mt-1 font-black uppercase text-[10px] tracking-widest text-white/50">Mesh Protocol Active</span>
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
                const pos = await new Promise<GeolocationPosition | null>((res) =>
                  navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 5000 })
                );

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
                  await navigator.share({ title: "🚨 SOS EMERGENCY", text: "DISTRESS SIGNAL", files: [file] }).catch(() => {});
                }
              } finally {
                setSosSending(false);
              }
            }}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-foreground py-4 text-sm font-black uppercase tracking-widest text-background shadow-2xl transition-all active:scale-95 disabled:opacity-60"
          >
            {sosSending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <><Radio className="h-5 w-5 animate-pulse" strokeWidth={3} /> Quick SOS</>
            )}
          </button>
        </div>
      </div>

      <p className="-mt-1 mb-4 text-sm text-muted-foreground font-medium">
        {active.length} active mesh {active.length === 1 ? "signal" : "signals"} detected nearby.
      </p>

      {messages.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-4">
          {active.map((m, i) => (
            <MessageCard key={m.id} msg={m} index={i} />
          ))}
          
          {expired.length > 0 && (
            <div className="pt-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Expired History ({expired.length})
                </h3>
                <button
                  onClick={handlePrune}
                  disabled={pruning}
                  className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground transition active:scale-95 disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  {pruning ? "Cleaning" : "Prune"}
                </button>
              </div>
              <div className="space-y-4 opacity-50 grayscale scale-[0.98]">
                {expired.map((m, i) => (
                  <MessageCard key={m.id} msg={m} index={i} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-12 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/40">
        <Database className="h-3 w-3" />
        Local Node · {messages.length} Packets
      </div>

      <Link
        to="/create"
        className="fixed bottom-24 right-1/2 z-40 flex translate-x-[min(13rem,50vw-1.5rem)] items-center gap-2 rounded-full bg-foreground px-6 py-4 text-sm font-black uppercase tracking-widest text-background shadow-2xl transition active:scale-95"
      >
        <Plus className="h-5 w-5" strokeWidth={3} />
        Signal
      </Link>

      <AnimatePresence>
        {showMediaSOS && (
          <MediaSOSCapture
            onClose={() => setShowMediaSOS(false)}
            onCapture={async ({ imageDataUrl, audioBlob }) => {
              const pos = await new Promise<GeolocationPosition | null>((res) =>
                navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 4000 })
              );
              
              await messageStore.add({
                type: "alert",
                content: `🚨 SOS EMERGENCY: ${imageDataUrl ? "[Photo Proof]" : ""} ${audioBlob ? "[Voice Packet]" : ""} Life-threatening.`,
                expiry: Date.now() + 24 * 3600_000,
                lat: pos?.coords.latitude,
                lon: pos?.coords.longitude,
                locationName: pos ? "GPS Verified" : undefined,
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
    <div className="mt-10 flex flex-col items-center rounded-[2.5rem] border border-dashed border-border bg-card/40 px-8 py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary mb-6 shadow-sm">
        <Inbox className="h-8 w-8 text-muted-foreground/50" />
      </div>
      <h3 className="font-display text-xl font-black tracking-tight">Mesh is Quiet</h3>
      <p className="mt-2 text-sm text-muted-foreground font-medium px-4">
        Broadcast your first signal or scan a peer's QR code to begin sync.
      </p>
    </div>
  );
}
