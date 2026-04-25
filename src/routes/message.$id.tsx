import { createFileRoute, Link, useNavigate, useLocation } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { formatExpiry, formatTimestamp, messageStore, useMessages } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { Clock, Calendar, QrCode, Trash2, Info, MapPin, Map as MapIcon, Navigation, AlertTriangle, CheckCircle, Radio, Shield, Mic, Share2 } from "lucide-react";
import { MapPreview } from "@/components/MapPreview";

export const Route = createFileRoute("/message/$id")({
  head: ({ params }) => ({
    meta: [
      { title: "Payload Details — TURANT" },
      { name: "description", content: `Details for TURANT message ${params.id}` },
    ],
  }),
  component: MessageDetail,
});

const TYPE_MAP = {
  alert: { icon: AlertTriangle, color: "text-destructive", bg: "bg-destructive/10 border-destructive/20", glow: "glow-red" },
  info: { icon: Info, color: "text-info", bg: "bg-info/10 border-info/20", glow: "glow-blue" },
  safe: { icon: CheckCircle, color: "text-safe", bg: "bg-safe/10 border-safe/20", glow: "glow-green" },
};

function MessageDetail() {
  const { id } = Route.useParams();
  const messages = useMessages();
  const msg = messages.find((m) => m.id === id);
  const navigate = useNavigate();
  const location = useLocation();
  const isDuplicate = location.hash === "duplicate";

  if (!msg) {
    return (
      <AppShell title="404 Protocol" back>
        <div className="mt-10 flex flex-col items-center justify-center rounded-[2.5rem] border border-dashed border-border bg-card/30 p-10 text-center">
           <Radio className="mb-4 h-12 w-12 text-muted-foreground/30" />
           <p className="font-display text-lg font-black uppercase tracking-tight text-foreground">Payload Missing</p>
           <p className="mt-2 text-sm text-muted-foreground font-medium">This payload has expired or was removed from local storage.</p>
           <Link to="/" className="mt-6 rounded-2xl bg-foreground px-8 py-4 text-xs font-black uppercase tracking-widest text-background active:scale-95 transition-all">
             Return to Base
           </Link>
        </div>
      </AppShell>
    );
  }

  const expired = msg.expiry - Date.now() <= 0;
  const T = TYPE_MAP[msg.type];
  const Icon = T.icon;

  const remove = async () => {
    if (confirm("Purge this payload from local device storage?")) {
      await messageStore.remove(msg.id);
      navigate({ to: "/" });
    }
  };

  const [forwarding, setForwarding] = useState(false);
  const [forwardStatus, setForwardStatus] = useState<string | null>(null);

  // Convert base64 data URL back to a File object for native sharing
  const dataUrlToFile = (dataUrl: string, filename: string): File => {
    const [header, base64] = dataUrl.split(",");
    const mime = header.match(/:(.*?);/)?.[1] ?? "application/octet-stream";
    const bytes = atob(base64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    return new File([arr], filename, { type: mime });
  };

  const forwardEvidence = async () => {
    if (!navigator.share) {
      setForwardStatus("Native share not supported on this browser.");
      return;
    }
    setForwarding(true);
    setForwardStatus(null);
    try {
      const files: File[] = [];
      const shareText = `🚨 TURANT ${msg.type.toUpperCase()} — ${msg.content}`;

      if (msg.imageData) {
        files.push(dataUrlToFile(msg.imageData, "sos-evidence.jpg"));
      }
      if (msg.audioData) {
        files.push(dataUrlToFile(msg.audioData, "sos-voice.webm"));
      }

      if (files.length > 0) {
        // Check if browser supports sharing files
        if (navigator.canShare && navigator.canShare({ files })) {
          await navigator.share({ title: "🚨 TURANT Evidence", text: shareText, files });
          setForwardStatus("Evidence forwarded!");
        } else {
          // Fallback: share text + QR link only
          await navigator.share({ title: "🚨 TURANT Alert", text: shareText });
          setForwardStatus("Text forwarded! (Media sharing not supported on this browser)");
        }
      } else {
        // No media, share text only
        await navigator.share({ title: "🚨 TURANT Alert", text: shareText });
        setForwardStatus("Signal forwarded!");
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") {
        setForwardStatus("Forward cancelled.");
      }
    } finally {
      setForwarding(false);
    }
  };

  return (
    <AppShell back>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
        {isDuplicate && (
          <div className="flex items-start gap-3 rounded-2xl border border-info/30 bg-info/10 p-4 shadow-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
            <p className="text-[11px] font-black uppercase tracking-widest text-info leading-snug">
               Duplicate intercepted. Showing existing active payload.
            </p>
          </div>
        )}

        {/* Header Ribbon */}
        <div className={`mb-2 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 ${T.bg} shadow-sm`}>
           <Icon className={`h-4 w-4 ${T.color}`} strokeWidth={2.5} />
           <span className={`text-[10px] font-black uppercase tracking-widest ${T.color}`}>
             {msg.type} Payload
           </span>
        </div>

        <p className="font-display text-3xl font-black leading-tight tracking-tight text-foreground pb-2">
          {msg.content}
        </p>

        {/* ── Media Evidence Section ── */}
        {(msg.imageData || msg.audioData) && (
          <div className="space-y-4 rounded-3xl border border-border bg-secondary/20 p-5">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
               <Shield className="h-3 w-3" /> Digital Evidence
            </p>
            
            {msg.imageData && (
              <div className="overflow-hidden rounded-2xl border border-white/10 shadow-lg">
                <img src={msg.imageData} alt="Scene proof" className="w-full h-auto object-cover" />
              </div>
            )}

            {msg.audioData && (
              <div className="flex flex-col gap-3 rounded-2xl bg-black/40 p-4 border border-white/5">
                <div className="flex items-center gap-3">
                   <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-safe/10 text-safe">
                      <Mic className="h-5 w-5" />
                   </div>
                   <div className="flex-1">
                      <p className="text-[10px] font-black uppercase tracking-widest text-safe">Voice Packet</p>
                      <div className="mt-1 flex gap-1 items-end h-3">
                         {[1,2,3,4,5,6,3,5,2,4,6].map((h, i) => (
                           <div key={i} className="w-1 bg-safe/40 rounded-full animate-pulse" style={{ height: `${h * 15}%`, animationDelay: `${i * 0.1}s` }} />
                         ))}
                      </div>
                   </div>
                </div>
                <audio controls src={msg.audioData} className="w-full h-10 opacity-80" />
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <InfoTile icon={Calendar} label="Intercepted" value={formatTimestamp(msg.timestamp)} />
          <InfoTile icon={Clock} label={expired ? "Status" : "TTL"} value={expired ? "Expired" : formatExpiry(msg.expiry).replace("expires in ", "")} danger={expired} />
        </div>

        {msg.lat !== undefined && msg.lon !== undefined && (
          <div className="space-y-3">
            <MapPreview lat={msg.lat} lon={msg.lon} locationName={msg.locationName} />
            
            <div className="rounded-3xl border border-border bg-secondary/30 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  <Navigation className="h-3 w-3" />
                  Exact Fix
                </div>
                {!expired && (
                  <div className="flex h-5 w-5 items-center justify-center rounded-full bg-safe/10">
                    <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-safe" />
                  </div>
                )}
              </div>
              
              <div className="flex flex-col gap-1.5">
                <p className="font-mono text-[15px] font-black text-foreground tracking-widest">
                  {msg.lat.toFixed(6)}, {msg.lon.toFixed(6)}
                </p>
                {msg.locationName && (
                  <p className="text-xs font-bold text-safe flex items-center gap-1.5">
                    <MapPin className="h-3 w-3" />
                    {msg.locationName}
                  </p>
                )}
              </div>

              <a href={`https://www.google.com/maps?q=${msg.lat},${msg.lon}`} target="_blank" rel="noopener noreferrer" className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-secondary/80 py-3 text-[10px] font-black uppercase tracking-widest text-foreground hover:bg-secondary active:scale-95 transition-all">
                <MapIcon className="h-3.5 w-3.5" />
                Open external HUD
              </a>
            </div>
          </div>
        )}

        <div className="rounded-3xl border border-border bg-secondary/20 p-5 text-[10px] text-muted-foreground/60 font-mono font-bold tracking-widest">
          <p className="break-all mb-2">ID: {msg.id}</p>
          <div className="flex flex-col gap-1">
             <p>TX: {new Date(msg.timestamp).toLocaleString()}</p>
             <p>RX TTL: {new Date(msg.expiry).toLocaleString()}</p>
          </div>
        </div>

        {/* Forward Evidence — re-share audio+photo via OS native share (Bluetooth/AirDrop/Nearby Share) */}
        {(msg.imageData || msg.audioData) && (
          <div className="space-y-3">
            <button
              onClick={forwardEvidence}
              disabled={forwarding}
              className="w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-safe/30 bg-safe/10 py-4 text-xs font-black uppercase tracking-widest text-safe transition-all active:scale-95 hover:bg-safe/20 disabled:opacity-50"
            >
              <Share2 className="h-4 w-4" />
              {forwarding ? "Forwarding…" : "Forward Evidence (Relay to Next Node)"}
            </button>
            {forwardStatus && (
              <p className="text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">{forwardStatus}</p>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 pb-8">
          <Link to="/qr" search={{ id: msg.id }} className="flex items-center justify-center gap-2 rounded-2xl bg-foreground py-4 text-xs font-black uppercase tracking-widest text-background transition-all active:scale-95 shadow-xl">
            <QrCode className="h-4 w-4" /> Share Optically
          </Link>
          <button onClick={remove} className="flex items-center justify-center gap-2 rounded-2xl border-2 border-destructive/20 bg-destructive/5 py-4 text-xs font-black uppercase tracking-widest text-destructive transition-all active:scale-95 hover:bg-destructive/10">
            <Trash2 className="h-4 w-4" /> Purge
          </button>
        </div>
      </motion.div>
    </AppShell>
  );
}

function InfoTile({ icon: Icon, label, value, danger }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; danger?: boolean; }) {
  return (
    <div className="rounded-[1.5rem] border border-border bg-secondary/30 p-5">
      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <p className={`text-base font-black tracking-wide ${danger ? "text-destructive" : "text-foreground"}`}>
        {value}
      </p>
    </div>
  );
}
