import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { messageStore } from "@/lib/messages";
import { encodeMessageForQR } from "@/lib/qr";
import type { MessageType } from "@/lib/db";
import { Send, Loader2, MapPin, AlertTriangle, Info, CheckCircle, Navigation, Plus, Trash2, Soup, Droplets, Home, Stethoscope, Zap, LayoutGrid } from "lucide-react";
import QRCode from "qrcode";
import { EmergencyRelayModal } from "@/components/EmergencyRelayModal";
import { Message } from "@/lib/types";

export const Route = createFileRoute("/create")({
  head: () => ({
    meta: [
      { title: "Broadcast a Message — TURANT" },
      { name: "description", content: "Compose an alert, info update, or safe route to share offline." },
    ],
  }),
  component: CreatePage,
});

const TYPES: { id: MessageType; label: string; icon: any; color: string; bg: string; glow: string }[] = [
  { id: "alert", label: "Alert", icon: AlertTriangle, color: "text-destructive", bg: "bg-destructive/10 border-destructive/30", glow: "glow-red" },
  { id: "info", label: "Info", icon: Info, color: "text-info", bg: "bg-info/10 border-info/30", glow: "glow-blue" },
  { id: "safe", label: "Safe", icon: CheckCircle, color: "text-safe", bg: "bg-safe/10 border-safe/30", glow: "glow-green" },
];

const EXPIRIES = [
  { label: "1 hour", hours: 1 },
  { label: "3 hours", hours: 3 },
  { label: "6 hours", hours: 6 },
];

function CreatePage() {
  const navigate = useNavigate();
  const [type, setType] = useState<MessageType>("alert");
  const [content, setContent] = useState("");
  const [hours, setHours] = useState(3);
  const [includeLocation, setIncludeLocation] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lon: number; locationName?: string } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);
  const [createdMessage, setCreatedMessage] = useState<Message | null>(null);
  const [category, setCategory] = useState<Message["category"]>("general");
  const [checkpoints, setCheckpoints] = useState<{ id: string; text: string }[]>([]);

  const activeType = TYPES.find(t => t.id === type)!;

  const fetchLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser.");
      return;
    }
    setResolvingAddress(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        let locationName: string | undefined;

        if (window.navigator.onLine) {
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&zoom=14`,
              { signal: AbortSignal.timeout(6000) }
            );
            if (res.ok) {
              const data = await res.json();
              const a = data?.address ?? {};
              locationName = [
                a.road || a.pedestrian || a.neighbourhood,
                a.suburb || a.village || a.town || a.city_district,
                a.city || a.state_district || a.county,
                a.state,
                a.country_code?.toUpperCase(),
              ].filter(Boolean).join(", ");
            }
          } catch {}
        }
        setCoords({ lat, lon, locationName });
        setLocationError(null);
        setResolvingAddress(false);
      },
      (err) => {
        setIncludeLocation(false);
        setLocationError("Failed to get location. Check permissions.");
        setResolvingAddress(false);
        console.error(err);
      },
      { timeout: 10000, maximumAge: 60000 }
    );
  };
  
  const addCheckpoint = () => {
    setCheckpoints([...checkpoints, { id: crypto.randomUUID(), text: "" }]);
  };

  const removeCheckpoint = (id: string) => {
    setCheckpoints(checkpoints.filter(cp => cp.id !== id));
  };

  const updateCheckpoint = (id: string, text: string) => {
    setCheckpoints(checkpoints.map(cp => cp.id === id ? { ...cp, text } : cp));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isLocationPending = includeLocation && !coords && !locationError;
    if (!content.trim() || broadcasting || isLocationPending) return;
    setBroadcasting(true);

    try {
      const msgData: Parameters<typeof messageStore.add>[0] = {
        type,
        content: content.trim(),
        expiry: Date.now() + hours * 3600_000,
      };
      if (includeLocation && coords) {
        msgData.lat = coords.lat;
        msgData.lon = coords.lon;
        if (coords.locationName) msgData.locationName = coords.locationName;
      }
      if (type === "info") {
        msgData.category = category;
      }
      if (type === "safe" && checkpoints.length > 0) {
        msgData.checkpoints = checkpoints.filter(cp => cp.text.trim());
      }
      const msg = await messageStore.add(msgData);

      if (navigator.share) {
        try {
          const payload = encodeMessageForQR(msg);
          const qrDataUrl = await QRCode.toDataURL(payload, { width: 600, margin: 1 });
          const res = await fetch(qrDataUrl);
          const blob = await res.blob();
          const file = new File([blob], "turant-alert.png", { type: "image/png" });
          
          const shareData = {
            title: `TURANT ${msg.type.toUpperCase()}`,
            text: `[${msg.type.toUpperCase()}] ${msg.content}`,
            files: [file]
          };

          if (navigator.canShare && navigator.canShare(shareData)) {
            await navigator.share(shareData);
          } else {
             await navigator.share({ 
               title: `TURANT ${msg.type.toUpperCase()}`,
               text: `[${msg.type.toUpperCase()}] ${msg.content}` 
             });
          }
        } catch (err) {
          console.warn("Auto-share failed or dismissed", err);
        }
      }

      if (type === "alert") {
        setCreatedMessage(msg);
      } else {
        navigate({ to: "/qr", search: { id: msg.id } });
      }
    } catch (err) {
      console.error("Broadcast failed", err);
    } finally {
      setBroadcasting(false);
    }
  };

  return (
    <AppShell title="Broadcast" back>
      <form onSubmit={submit} className="space-y-6">
        
        {/* Signal Type Selector */}
        <section>
          <label className="mb-3 block text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Signal Type
          </label>
          <div className="grid grid-cols-3 gap-3">
            {TYPES.map((t) => {
              const active = type === t.id;
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setType(t.id)}
                  className={`relative flex flex-col items-center justify-center gap-2 rounded-2xl border-2 p-4 transition-all active:scale-95 ${
                    active
                      ? `${t.bg} ${t.glow}`
                      : "border-border bg-secondary/50 hover:bg-secondary"
                  }`}
                >
                  <Icon className={`h-6 w-6 ${active ? t.color : "text-muted-foreground"}`} strokeWidth={active ? 2.5 : 2} />
                  <span className={`text-[10px] font-black uppercase tracking-widest ${active ? t.color : "text-muted-foreground"}`}>
                    {t.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ── News Categories (Only for Info signals) ── */}
        <AnimatePresence>
          {type === "info" && (
            <motion.section
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <label className="mb-3 block text-[10px] font-black uppercase tracking-widest text-info">
                News Category
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "general", label: "General", icon: LayoutGrid },
                  { id: "food", label: "Food", icon: Soup },
                  { id: "water", label: "Water", icon: Droplets },
                  { id: "shelter", label: "Shelter", icon: Home },
                  { id: "medical", label: "Medical", icon: Stethoscope },
                  { id: "power", label: "Power", icon: Zap },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id as any)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 transition-all ${
                      category === cat.id
                        ? "bg-info/20 border-info/40 text-info"
                        : "bg-secondary/40 border-border text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    <cat.icon className="h-4 w-4" />
                    <span className="text-[9px] font-black uppercase tracking-tighter">{cat.label}</span>
                  </button>
                ))}
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Message Input */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <label htmlFor="content" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Packet Content
            </label>
            <span className={`text-[10px] font-bold ${content.length > 200 ? "text-destructive" : "text-muted-foreground/60"}`}>
              {content.length} / 240
            </span>
          </div>
          <div className="relative">
            <textarea
              id="content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={240}
              rows={4}
              placeholder="Detail the emergency, request, or safe route instructions..."
              className="w-full resize-none rounded-2xl border border-border bg-secondary/30 p-5 text-sm font-medium leading-relaxed text-foreground outline-none transition-all focus:border-white/20 focus:bg-secondary/60 focus:ring-4 focus:ring-white/5"
            />
            {/* Glowing corner brackets when focused/active */}
            <AnimatePresence>
              {content.length > 0 && (
                 <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 rounded-2xl border border-transparent shadow-[0_0_20px_hsla(0,0%,100%,0.03)]" />
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* ── Route Checkpoints (Only for Safe Routes) ── */}
        <AnimatePresence>
          {type === "safe" && (
            <motion.section
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <label className="mb-3 block text-[10px] font-black uppercase tracking-widest text-safe">
                Tactical Navigation Path
              </label>
              <div className="space-y-3 rounded-3xl border border-safe/20 bg-safe/5 p-5">
                <p className="text-[10px] font-medium text-safe/60 leading-relaxed mb-2">
                  Add step-by-step instructions or landmarks to guide peers to safety.
                </p>
                
                <div className="space-y-2">
                  {checkpoints.map((cp, idx) => (
                    <div key={cp.id} className="flex gap-2">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-safe/10 text-safe text-[10px] font-black">
                        {idx + 1}
                      </div>
                      <input
                        type="text"
                        value={cp.text}
                        onChange={(e) => updateCheckpoint(cp.id, e.target.value)}
                        placeholder="e.g. Turn left at the bridge..."
                        className="flex-1 rounded-xl border border-border bg-background px-4 py-2 text-xs font-medium outline-none focus:border-safe/40 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => removeCheckpoint(cp.id)}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-destructive transition-all"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={addCheckpoint}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-safe/30 py-3 text-[10px] font-black uppercase tracking-widest text-safe hover:bg-safe/10 transition-all"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Checkpoint
                </button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Expiry Selector */}
        <section>
          <label className="mb-3 block text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            TTL (Time To Live)
          </label>
          <div className="grid grid-cols-3 gap-3">
            {EXPIRIES.map((opt) => (
              <button
                key={opt.hours}
                type="button"
                onClick={() => setHours(opt.hours)}
                className={`rounded-xl border border-border p-3 text-xs font-black uppercase tracking-widest transition-all ${
                  hours === opt.hours
                    ? "bg-foreground text-background"
                    : "bg-secondary/40 text-muted-foreground hover:bg-secondary"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* Location Switch */}
        <section>
          <label className={`flex cursor-pointer items-center justify-between rounded-2xl border ${includeLocation ? 'border-safe/30 bg-safe/5' : 'border-border bg-secondary/30'} p-5 transition-all`}>
            <div className="flex-1 min-w-0 pr-4">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Navigation className={`h-4 w-4 ${includeLocation ? 'text-safe' : 'text-muted-foreground'}`} />
                Attach GPS Fix
              </div>
              
              {resolvingAddress ? (
                <div className="mt-2 flex items-center gap-2 text-xs font-medium text-safe animate-pulse">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Triangulating position…
                </div>
              ) : coords?.locationName ? (
                <div className="mt-2 text-[11px] font-black uppercase tracking-wider text-safe truncate">
                  📍 {coords.locationName}
                </div>
              ) : coords ? (
                <div className="mt-2 text-[11px] font-mono font-black tracking-widest text-safe flex items-center gap-1.5 opacity-80">
                  <div className="h-1.5 w-1.5 bg-safe rounded-full animate-pulse" />
                  LAT: {coords.lat.toFixed(4)} LON: {coords.lon.toFixed(4)}
                </div>
              ) : (
                <div className="mt-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">
                  Allows peers to locate you on Radar
                </div>
              )}
            </div>
            
            <div
              className={`relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                includeLocation ? "bg-safe glow-green" : "bg-muted"
              }`}
              onClick={(e) => {
                e.preventDefault();
                if (!includeLocation) fetchLocation();
                setIncludeLocation(!includeLocation);
              }}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  includeLocation ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </div>
          </label>
          {locationError && (
            <p className="mt-3 text-xs font-bold text-destructive px-2 flex items-center gap-1">
               <AlertTriangle className="h-3 w-3" /> {locationError}
            </p>
          )}
        </section>

        {/* Submit Button */}
        <motion.button
          type="submit"
          disabled={!content.trim() || broadcasting || (includeLocation && !coords && !locationError)}
          whileTap={{ scale: 0.96 }}
          className={`group mt-6 flex w-full items-center justify-center gap-3 rounded-[2rem] py-5 text-xs font-black uppercase tracking-[0.2em] transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
            activeType.bg.split(' ')[0]
          } ${activeType.color} ${activeType.glow} border ${activeType.bg.split(' ')[1]}`}
        >
          {broadcasting ? (
            <><Loader2 className="h-5 w-5 animate-spin" /> Fusing Payload…</>
          ) : (includeLocation && !coords && !locationError) ? (
            <><Loader2 className="h-5 w-5 animate-spin" /> Awaiting GPS Lock…</>
          ) : (
            <>
              <Send className="h-5 w-5" strokeWidth={2.5} />
              Broadcast to Mesh
            </>
          )}
        </motion.button>
      </form>

      {createdMessage && (
        <EmergencyRelayModal
          message={createdMessage}
          open={true}
          onClose={() => navigate({ to: "/qr", search: { id: createdMessage.id } })}
        />
      )}
    </AppShell>
  );
}
