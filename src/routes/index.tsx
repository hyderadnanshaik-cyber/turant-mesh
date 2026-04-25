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
          Broadcast your location + photo + voice to nearby rescuers.
          <strong> Zero signal. Zero servers.</strong>
        </p>

        {/* Two action buttons */}
        <div className="grid grid-cols-2 gap-2 mb-3">
          <button
            onClick={() => setShowMediaSOS(true)}
            className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-destructive/30 bg-destructive/10 py-2.5 text-xs font-bold text-destructive transition active:scale-95"
          >
            <Camera className="h-3.5 w-3.5" /> Add Photo
          </button>
          <button
            onClick={() => setShowMediaSOS(true)}
            className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-destructive/30 bg-destructive/10 py-2.5 text-xs font-bold text-destructive transition active:scale-95"
          >
            <Mic className="h-3.5 w-3.5" /> Add Voice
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
                content: "🚨 SOS EMERGENCY: Life-threatening situation. Need immediate assistance.",
                expiry: Date.now() + 24 * 3600_000,
                lat: pos?.coords.latitude,
                lon: pos?.coords.longitude,
                locationName: pos ? "GPS Acquired" : undefined,
              });

              if (navigator.share) {
                const payload = encodeMessageForQR(msg);
                const qrDataUrl = await QRCode.toDataURL(payload, { width: 600, margin: 1 });
                const qrRes = await fetch(qrDataUrl);
                const qrBlob = await qrRes.blob();
                const file = new File([qrBlob], "sos-distress.png", { type: "image/png" });
                await navigator.share({
                  title: "🚨 SOS DISTRESS SIGNAL",
                  text: `URGENT SOS at ${pos?.coords.latitude?.toFixed(5) ?? "unknown"}, ${pos?.coords.longitude?.toFixed(5) ?? ""} — TURANT Emergency Alert`,
                  files: navigator.canShare?.({ files: [file] }) ? [file] : undefined,
                }).catch(console.warn);
              }
            } finally {
              setSosSending(false);
            }
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive py-3 text-sm font-bold text-destructive-foreground shadow-lg shadow-destructive/30 transition active:scale-95 disabled:opacity-60"
        >
          {sosSending ? (
            <><span className="animate-pulse">⏳</span> Sending…</>
          ) : (
            <><Radio className="h-4 w-4" /> Quick SOS (Location Only)</>
          )}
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

      {/* Media SOS Modal */}
      <AnimatePresence>
        {showMediaSOS && (
          <MediaSOSCapture
            onClose={() => setShowMediaSOS(false)}
            onCapture={async ({ imageDataUrl, audioBlob }) => {
              // Close modal immediately so UI doesn't hang
              setShowMediaSOS(false);

              // 1. Get GPS (best-effort, won't block if denied)
              const pos = await new Promise<GeolocationPosition>((res, rej) =>
                navigator.geolocation.getCurrentPosition(res, rej, { timeout: 6000 })
              ).catch(() => null);

              // 2. Save to local IndexedDB (offline-first)
              const contentParts = ["🚨 SOS EMERGENCY: Need immediate assistance."];
              if (imageDataUrl) contentParts.push("Photo evidence attached.");
              if (audioBlob)    contentParts.push("Voice memo attached.");
              if (pos)          contentParts.push(`Location: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);

              const msg = await messageStore.add({
                type: "alert",
                content: contentParts.join(" "),
                expiry: Date.now() + 24 * 3600_000,
                lat: pos?.coords.latitude,
                lon: pos?.coords.longitude,
                locationName: pos ? "GPS Acquired" : undefined,
              });

              // 3. Build files array (all client-side, no fetch to any server)
              const files: File[] = [];

              if (imageDataUrl) {
                // Convert data URL → Blob → File
                const byteStr = atob(imageDataUrl.split(",")[1]);
                const arr = new Uint8Array(byteStr.length);
                for (let i = 0; i < byteStr.length; i++) arr[i] = byteStr.charCodeAt(i);
                files.push(new File([arr], "sos-photo.jpg", { type: "image/jpeg" }));
              }

              if (audioBlob) {
                files.push(new File([audioBlob], "sos-voice.webm", { type: audioBlob.type }));
              }

              // Always include QR code as emergency text fallback
              const { encodeMessageForQR } = await import("@/lib/qr");
              const { default: QRCode } = await import("qrcode");
              const payload = encodeMessageForQR(msg);
              const qrDataUrl = await QRCode.toDataURL(payload, { width: 600, margin: 1 });
              const qrByteStr = atob(qrDataUrl.split(",")[1]);
              const qrArr = new Uint8Array(qrByteStr.length);
              for (let i = 0; i < qrByteStr.length; i++) qrArr[i] = qrByteStr.charCodeAt(i);
              files.push(new File([qrArr], "sos-qr.png", { type: "image/png" }));

              // 4. Trigger native OS share sheet (AirDrop / Quick Share) — automatic, no extra tap
              if (!navigator.share) {
                // Fallback: copy coordinates to clipboard
                await navigator.clipboard?.writeText(contentParts.join("\n")).catch(() => {});
                alert("Share not supported on this browser. SOS saved to your feed.");
                return;
              }

              const canShareFiles = navigator.canShare?.({ files }) ?? false;

              await navigator.share({
                title: "🚨 SOS DISTRESS SIGNAL — TURANT",
                text: contentParts.join(" "),
                files: canShareFiles ? files : undefined,
              }).catch(console.warn);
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
