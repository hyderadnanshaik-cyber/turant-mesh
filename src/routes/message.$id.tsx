import { createFileRoute, Link, useNavigate, useLocation } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { formatExpiry, formatTimestamp, messageStore, useMessages } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { Clock, Calendar, QrCode, Trash2, Info, MapPin, Map as MapIcon, Navigation, AlertTriangle, CheckCircle, Radio, Shield, Mic, Share2, MessageSquare, Phone, UserCheck, MessageCircle, Printer, Soup, Droplets, Home, Stethoscope, Zap, LayoutGrid } from "lucide-react";
import { MapPreview } from "@/components/MapPreview";
import { contactsStore, type Contact } from "@/lib/contacts";
import { PosterGenerator } from "@/components/PosterGenerator";
import { AnimatePresence } from "framer-motion";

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
  ack: { icon: UserCheck, color: "text-safe", bg: "bg-safe/10 border-safe/20", glow: "glow-green" },
};

function MessageDetail() {
  const { id } = Route.useParams();
  const messages = useMessages();
  const msg = messages.find((m) => m.id === id);
  const navigate = useNavigate();
  const location = useLocation();
  const isDuplicate = location.hash === "duplicate";
  const [showPoster, setShowPoster] = useState(false);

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

  const [responding, setResponding] = useState(false);
  const [responseContent, setResponseContent] = useState("");

  const sendResponse = async () => {
    if (!responseContent.trim()) return;
    const responseMsg = await messageStore.add({
      content: `CONFIRMATION [ID:${msg.id.slice(0,4)}]: ${responseContent}`,
      type: "ack",
      expiry: Date.now() + 1000 * 60 * 60 * 2, // 2 hour expiry
    });
    navigate({ to: "/qr", search: { id: responseMsg.id } });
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
           {msg.type === "info" && msg.category ? (
             (() => {
               const cats = {
                 general: LayoutGrid,
                 food: Soup,
                 water: Droplets,
                 shelter: Home,
                 medical: Stethoscope,
                 power: Zap
               };
               const CatIcon = cats[msg.category] || LayoutGrid;
               return <CatIcon className={`h-4 w-4 ${T.color}`} strokeWidth={2.5} />;
             })()
           ) : (
             <Icon className={`h-4 w-4 ${T.color}`} strokeWidth={2.5} />
           )}
           <span className={`text-[10px] font-black uppercase tracking-widest ${T.color}`}>
             {msg.type} {msg.category ? `· ${msg.category}` : "Payload"}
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

        {/* ── Alert Emergency Contacts (SMS — works offline via cellular) ── */}
        {(() => {
          const contacts = contactsStore.getAll();
          const locationText = msg.locationName || (msg.lat !== undefined ? `${msg.lat.toFixed(5)}, ${msg.lon!.toFixed(5)}` : "");
          const smsBody = `🚨 TURANT ALERT: ${msg.content}${locationText ? `\nLOC: ${locationText}` : ""}\nTime: ${new Date(msg.timestamp).toLocaleString()}`;
          
          return (
            <div className="rounded-3xl border border-border bg-secondary/30 p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${msg.type === "alert" ? "bg-destructive text-destructive" : "bg-foreground text-background"} bg-opacity-10`}>
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Emergency Signal Relay</p>
                  <p className="text-xs font-bold text-foreground">
                    {contacts.length > 0 ? `Notify ${contacts.length} Contact${contacts.length > 1 ? "s" : ""}` : "No Emergency Contacts"}
                  </p>
                </div>
              </div>
              
              {contacts.length > 0 ? (
                <div className="grid grid-cols-1 gap-2">
                  {contacts.map((c) => (
                    <a
                      key={c.id}
                      href={contactsStore.buildSmsLink(c.phone, smsBody)}
                      className="flex items-center gap-3 rounded-2xl bg-background/50 border border-border p-3 transition-all active:scale-95 hover:bg-secondary/50 group"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground font-black text-xs">
                        {c.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-black text-foreground truncate">{c.name}</p>
                        <p className="text-[9px] font-mono text-muted-foreground/60">{c.phone}</p>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-xl bg-destructive/10 px-3 py-2 transition-colors group-hover:bg-destructive/20">
                        <MessageSquare className="h-3 w-3 text-destructive" />
                        <span className="text-[9px] font-black uppercase tracking-widest text-destructive">Alert NOW</span>
                      </div>
                    </a>
                  ))}
                </div>
              ) : (
                <Link to="/contacts" className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-border py-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground transition-all hover:bg-secondary active:scale-95">
                  Set Emergency Contacts
                </Link>
              )}
            </div>
          );
        })()}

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

        {/* ── Tactical Navigation Path (Safe Routes) ── */}
        {msg.checkpoints && msg.checkpoints.length > 0 && (
          <div className="rounded-[2rem] border border-safe/30 bg-safe/5 p-6 space-y-4">
             <div className="flex items-center gap-2 mb-2">
                <Navigation className="h-4 w-4 text-safe" />
                <p className="text-[10px] font-black uppercase tracking-widest text-safe">Tactical Navigation Path</p>
             </div>

             <div className="relative space-y-6 pl-4">
                {/* Vertical Line */}
                <div className="absolute left-[27px] top-4 bottom-4 w-0.5 border-l-2 border-dashed border-safe/20" />

                {msg.checkpoints.map((cp, idx) => (
                  <div key={cp.id} className="relative flex items-start gap-4">
                     <div className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-safe text-background text-[10px] font-black shadow-[0_0_15px_rgba(34,197,94,0.4)]">
                        {idx + 1}
                     </div>
                     <div className="flex-1 pt-0.5">
                        <p className="text-[13px] font-bold text-foreground leading-snug">{cp.text}</p>
                     </div>
                  </div>
                ))}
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

        {/* ── Respond to Signal (Proof of Interception) ── */}
        {!expired && msg.type !== "ack" && (
          <div className="rounded-3xl border border-border bg-secondary/30 p-5 space-y-4">
            {!responding ? (
              <button
                onClick={() => setResponding(true)}
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-secondary py-4 text-xs font-black uppercase tracking-widest text-foreground transition-all active:scale-95 border border-border hover:bg-secondary/80"
              >
                <MessageCircle className="h-4 w-4" /> Respond to Signal
              </button>
            ) : (
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                  <UserCheck className="h-3 w-3" /> Confirmation Protocol
                </p>
                <div className="flex flex-wrap gap-2">
                  {["Acknowledge & Relaying", "Help is on the way", "Safe. Recieved.", "Proceed to Base"].map((text) => (
                    <button
                      key={text}
                      onClick={() => setResponseContent(text)}
                      className={`rounded-xl px-3 py-2 text-[10px] font-bold transition-all border ${
                        responseContent === text ? "bg-foreground text-background border-foreground" : "bg-background/40 border-border text-foreground hover:bg-background/60"
                      }`}
                    >
                      {text}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={responseContent}
                  onChange={(e) => setResponseContent(e.target.value)}
                  placeholder="Custom response..."
                  className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium outline-none focus:border-foreground/50 transition-all"
                />
                <div className="flex gap-2">
                  <button onClick={() => { setResponding(false); setResponseContent(""); }} className="flex-1 rounded-2xl bg-secondary/50 py-3 text-[10px] font-black uppercase text-muted-foreground">Cancel</button>
                  <button
                    onClick={sendResponse}
                    disabled={!responseContent.trim()}
                    className="flex-[2] rounded-2xl bg-safe py-3 text-[10px] font-black uppercase text-white shadow-lg glow-green disabled:opacity-50"
                  >
                    Confirm & Show QR
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        )}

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
            <QrCode className="h-4 w-4" /> Share
          </Link>
          <button onClick={() => setShowPoster(true)} className="flex items-center justify-center gap-2 rounded-2xl border-2 border-border bg-secondary/30 py-4 text-xs font-black uppercase tracking-widest text-foreground transition-all active:scale-95 hover:bg-secondary">
            <Printer className="h-4 w-4" /> Poster
          </button>
        </div>

        <button onClick={remove} className="w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-destructive/20 bg-destructive/5 py-4 text-xs font-black uppercase tracking-widest text-destructive transition-all active:scale-95 hover:bg-destructive/10 mb-8">
          <Trash2 className="h-4 w-4" /> Purge from Device
        </button>
      </motion.div>

      {/* ── Poster Generator Overlay ── */}
      <AnimatePresence>
        {showPoster && (
          <PosterGenerator 
            message={msg} 
            onClose={() => setShowPoster(false)} 
          />
        )}
      </AnimatePresence>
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
