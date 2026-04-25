import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { MessageCard } from "@/components/MessageCard";
import { messageStore, useMessages, useOnlineStatus } from "@/lib/messages";
import { Database, Inbox, Plus, Trash2, Siren, Radio, Camera, Mic, Loader2, Zap, Shield } from "lucide-react";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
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
  console.log("TURANT v1.2.5 — Position Fix Active");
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

  const handleQuickSOS = async () => {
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
        const qrDataUrl = await QRCode.toDataURL(encodeMessageForQR(msg), { width: 600, margin: 1 });
        const bytes = atob(qrDataUrl.split(",")[1]);
        const arr = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
        await navigator.share({
          title: "🚨 SOS EMERGENCY",
          text: "DISTRESS SIGNAL — TURANT Mesh Beacon",
          files: [new File([arr], "sos-beacon.png", { type: "image/png" })],
        }).catch(() => {});
      }
    } finally {
      setSosSending(false);
    }
  };

  return (
    <AppShell title="Live Feed">

      {/* ── SOS Command Center ── */}
      <div className="relative mb-6 overflow-hidden rounded-[2rem] gradient-sos p-[1.5px]">
        <div className="rounded-[calc(2rem-1.5px)] bg-[hsl(0,60%,12%)] p-5">

          {/* Header row */}
          <div className="flex items-center gap-4 mb-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive text-white glow-red">
                <Siren className="h-7 w-7" strokeWidth={2.5} />
              </div>
              {/* Triple-ring pulse */}
              <span className="absolute inset-0 rounded-2xl bg-destructive/40 animate-ping" />
            </div>
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.25em] text-destructive/80 mb-0.5">● BEACON ACTIVE</p>
              <h3 className="font-display text-2xl font-black tracking-tight text-white leading-none">SOS Command</h3>
            </div>
          </div>

          {/* Description */}
          <p className="mb-5 text-sm text-white/70 leading-relaxed font-medium">
            Broadcast evidence to a nearby rescuer.&nbsp;
            <span className="text-white/40 text-[10px] font-black uppercase tracking-widest">Zero servers · Fully offline</span>
          </p>

          {/* Media capture buttons */}
          <div className="grid grid-cols-2 gap-2.5 mb-3">
            <button
              onClick={() => setShowMediaSOS(true)}
              className="group flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs font-black uppercase tracking-widest text-white transition-all hover:bg-white/10 active:scale-95"
            >
              <Camera className="h-4 w-4 text-destructive group-hover:scale-110 transition-transform" />
              Photo Evidence
            </button>
            <button
              onClick={() => setShowMediaSOS(true)}
              className="group flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs font-black uppercase tracking-widest text-white transition-all hover:bg-white/10 active:scale-95"
            >
              <Mic className="h-4 w-4 text-safe group-hover:scale-110 transition-transform" />
              Voice Proof
            </button>
          </div>

          {/* Primary CTA */}
          <button
            disabled={sosSending}
            onClick={handleQuickSOS}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-destructive py-4 text-sm font-black uppercase tracking-widest text-white glow-red transition-all active:scale-95 disabled:opacity-50"
          >
            {sosSending
              ? <><Loader2 className="h-5 w-5 animate-spin" /> Sending…</>
              : <><Radio className="h-5 w-5" strokeWidth={3} /> Quick SOS — Share Beacon</>
            }
          </button>
        </div>
      </div>

      {/* ── Stats bar ── */}
      <div className="mb-5 flex items-center justify-between px-1">
        <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">
          {active.length} Active {active.length === 1 ? "Signal" : "Signals"}
        </p>
        <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground/50">
          <Database className="h-3 w-3" />
          {messages.length} Stored
        </div>
      </div>

      {/* ── Message Feed ── */}
      {messages.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-3">
          {active.map((m, i) => <MessageCard key={m.id} msg={m} index={i} />)}

          {expired.length > 0 && (
            <div className="pt-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/50">
                  Expired · {expired.length}
                </p>
                <button
                  onClick={handlePrune}
                  disabled={pruning}
                  className="flex items-center gap-1 rounded-lg bg-secondary px-3 py-1 text-[9px] font-black uppercase tracking-widest text-muted-foreground transition active:scale-95"
                >
                  <Trash2 className="h-3 w-3" />
                  {pruning ? "Clearing…" : "Clear all"}
                </button>
              </div>
              <div className="space-y-3 opacity-40 grayscale">
                {expired.map((m, i) => <MessageCard key={m.id} msg={m} index={i} />)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Floating broadcast button ── */}
      <Link
        to="/create"
        className="fixed bottom-28 right-5 z-40 flex items-center gap-2 rounded-2xl bg-destructive px-5 py-4 text-sm font-black uppercase tracking-wider text-white glow-red shadow-2xl transition-all active:scale-95"
      >
        <Plus className="h-5 w-5" strokeWidth={3} />
        Broadcast
      </Link>

      {/* ── Media SOS Modal ── */}
      <AnimatePresence>
        {showMediaSOS && (
          <MediaSOSCapture
            onClose={() => setShowMediaSOS(false)}
            onCapture={async ({ imageDataUrl, audioBlob, content }) => {
              const pos = await new Promise<GeolocationPosition | null>((res) =>
                navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 4000 })
              );

              let audioData: string | undefined;
              if (audioBlob) {
                audioData = await new Promise((res) => {
                  const reader = new FileReader();
                  reader.onloadend = () => res(reader.result as string);
                  reader.readAsDataURL(audioBlob);
                });
              }
              
              await messageStore.add({
                type: "alert",
                content: content || `🚨 SOS: ${imageDataUrl ? "[📷 Photo]" : ""}${audioBlob ? " [🎙 Voice]" : ""} Life-threatening emergency.`,
                expiry: Date.now() + 24 * 3600_000,
                lat: pos?.coords.latitude,
                lon: pos?.coords.longitude,
                locationName: pos ? "GPS Verified" : undefined,
                imageData: imageDataUrl,
                audioData: audioData,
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
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-6 flex flex-col items-center rounded-[2rem] border border-dashed border-border/60 bg-card/40 px-8 py-20 text-center"
    >
      <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary">
        <Inbox className="h-8 w-8 text-muted-foreground/40" />
      </div>
      <h3 className="font-display text-xl font-black tracking-tight text-foreground">Mesh is Silent</h3>
      <p className="mt-2 max-w-[220px] text-sm text-muted-foreground leading-relaxed">
        Broadcast a signal or scan a nearby peer to begin sync.
      </p>
      <div className="mt-8 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground/30">
        <Shield className="h-3 w-3" /> Fully Encrypted · No Servers
      </div>
    </motion.div>
  );
}
