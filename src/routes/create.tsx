import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { TypeBadge } from "@/components/TypeBadge";
import { messageStore } from "@/lib/messages";
import { encodeMessageForQR } from "@/lib/qr";
import type { MessageType } from "@/lib/db";
import { Send, Loader2, MapPin } from "lucide-react";
import QRCode from "qrcode";

export const Route = createFileRoute("/create")({
  head: () => ({
    meta: [
      { title: "Broadcast a Message — TURANT" },
      { name: "description", content: "Compose an alert, info update, or safe route to share offline." },
    ],
  }),
  component: CreatePage,
});

const TYPES: MessageType[] = ["alert", "info", "safe"];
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
            // Try reverse geocoding via OpenStreetMap Nominatim (needs internet at creation time only)
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&zoom=14`,
              { signal: AbortSignal.timeout(6000) }
            );
            if (res.ok) {
              const data = await res.json();
              const a = data?.address ?? {};
              // Build a concise human-readable label
              locationName = [
                a.road || a.pedestrian || a.neighbourhood,
                a.suburb || a.village || a.town || a.city_district,
                a.city || a.state_district || a.county,
                a.state,
                a.country_code?.toUpperCase(),
              ]
                .filter(Boolean)
                .join(", ");
            }
          } catch {
            // Silently fall back to coordinates
          }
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
      const msg = await messageStore.add(msgData);

      // AUTOMATIC P2P SHARE START
      // By calling this here (inside the submit click handler), 
      // we satisfy the browser's "User Activation" requirement perfectly.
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

      navigate({ to: "/qr", search: { id: msg.id } });
    } catch (err) {
      console.error("Broadcast failed", err);
    } finally {
      setBroadcasting(false);
    }
  };

  return (
    <AppShell title="Broadcast" back>
      <form onSubmit={submit} className="space-y-6">
        <section>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Message type
          </label>
          <div className="grid grid-cols-3 gap-2">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`flex items-center justify-center rounded-xl border-2 p-3 transition ${
                  type === t
                    ? "border-foreground bg-card"
                    : "border-transparent bg-secondary/60"
                }`}
              >
                <TypeBadge type={t} />
              </button>
            ))}
          </div>
        </section>

        <section>
          <label
            htmlFor="content"
            className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Message
          </label>
          <textarea
            id="content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={240}
            rows={5}
            placeholder="Be clear and specific. Include location, action, and time."
            className="w-full resize-none rounded-2xl border border-border bg-card p-4 text-base leading-relaxed outline-none transition focus:border-foreground focus:ring-4 focus:ring-foreground/5"
          />
          <div className="mt-1 text-right text-xs text-muted-foreground">
            {content.length} / 240
          </div>
        </section>

        <section>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Expires in
          </label>
          <div className="grid grid-cols-3 gap-2">
            {EXPIRIES.map((opt) => (
              <button
                key={opt.hours}
                type="button"
                onClick={() => setHours(opt.hours)}
                className={`rounded-xl border-2 p-3 text-sm font-semibold transition ${
                  hours === opt.hours
                    ? "border-foreground bg-card"
                    : "border-transparent bg-secondary/60 text-muted-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border-2 border-border bg-card p-4 transition-colors">
            <div className="flex-1 min-w-0 pr-3">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                Attach my location
              </div>
              {resolvingAddress ? (
                <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground animate-pulse">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Resolving address…
                </div>
              ) : coords?.locationName ? (
                <div className="mt-1 text-xs text-safe font-medium truncate">
                  📍 {coords.locationName}
                </div>
              ) : coords ? (
                <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-alert/10 px-2 py-1 text-[13px] font-mono font-bold text-alert border border-alert/20">
                  <div className="h-2 w-2 rounded-full bg-alert animate-pulse" />
                  GPS: {coords.lat.toFixed(5)}, {coords.lon.toFixed(5)}
                </div>
              ) : (
                <div className="mt-0.5 text-xs text-muted-foreground">
                  Helps receivers find you on the radar
                </div>
              )}
            </div>
            <div
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                includeLocation ? "bg-safe" : "bg-muted"
              }`}
              onClick={() => {
                if (!includeLocation) fetchLocation();
                setIncludeLocation(!includeLocation);
              }}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  includeLocation ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </div>
          </label>
          {locationError && (
            <p className="mt-2 text-xs text-destructive">{locationError}</p>
          )}
        </section>

        <motion.button
          type="submit"
          disabled={!content.trim() || broadcasting || (includeLocation && !coords && !locationError)}
          whileTap={{ scale: 0.97 }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-alert py-4 text-base font-bold text-alert-foreground shadow-lg shadow-alert/25 transition disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
        >
          {broadcasting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (includeLocation && !coords && !locationError) ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Waiting for Location...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" strokeWidth={2.5} />
              Broadcast & Generate QR
            </>
          )}
        </motion.button>
      </form>
    </AppShell>
  );
}
