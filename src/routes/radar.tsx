import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo, useRef } from "react";
import { AppShell } from "@/components/AppShell";
import { useMessages } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { MapPin, Navigation2, Compass, AlertCircle, Map as MapIcon, Layers, Radio } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export const Route = createFileRoute("/radar")({
  head: () => ({
    meta: [
      { title: "Radar — TURANT" },
      { name: "description", content: "View offline broadcast locations." },
    ],
  }),
  component: RadarPage,
});

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  // Haversine formula
  const R = 6371e3; // metres
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // in metres
}

function calculateBearing(lat1: number, lon1: number, lat2: number, lon2: number) {
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const λ1 = (lon1 * Math.PI) / 180;
  const λ2 = (lon2 * Math.PI) / 180;

  const y = Math.sin(λ2 - λ1) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1);
  const θ = Math.atan2(y, x);
  return ((θ * 180) / Math.PI + 360) % 360; // in degrees
}

function getToneColor(type: string) {
  if (type === "alert") return "#ef4444"; // text-destructive
  if (type === "safe") return "#22c55e"; // safe
  return "#eab308"; // info
}

function RadarPage() {
  const messages = useMessages();
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"radar" | "map">("radar");
  const isOnline = typeof window !== 'undefined' && window.navigator.onLine;

  const [leafletReady, setLeafletReady] = useState(!!window?.L);
  useEffect(() => {
    if (leafletReady) return;
    const interval = setInterval(() => {
      if (window.L) {
        setLeafletReady(true);
        clearInterval(interval);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [leafletReady]);

  const mapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (view !== "map" || !isOnline || !coords || !leafletReady || !mapRef.current || !window.L) return;

    const map = window.L.map(mapRef.current, {
      center: [coords.lat, coords.lon],
      zoom: 13,
      zoomControl: false,
    });

    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);

    // User marker
    const userIcon = window.L.divIcon({
      className: "user-marker",
      html: `<div style="background-color: #3b82f6; width: 14px; height: 14px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 10px rgba(59, 130, 246, 0.5);"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
    window.L.marker([coords.lat, coords.lon], { icon: userIcon }).addTo(map);

    // Message markers
    messages.forEach(msg => {
      if (msg.lat === undefined || msg.lon === undefined) return;
      const color = msg.type === 'alert' ? '#ef4444' : msg.type === 'safe' ? '#22c55e' : '#eab308';
      const icon = window.L.divIcon({
        className: "msg-marker",
        html: `<div style="background-color: ${color}; width: 12px; height: 12px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 10px ${color}80;"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      });
      window.L.marker([msg.lat, msg.lon], { icon })
        .bindPopup(`<strong>${msg.type.toUpperCase()}</strong><br>${msg.content}`)
        .addTo(map);
    });

    return () => map.remove();
  }, [view, isOnline, coords, messages]);

  useEffect(() => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setError(null);
      },
      (err) => {
        setError("Location access denied or unavailable.");
      },
      { enableHighAccuracy: true, maximumAge: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const activeWithCoords = useMemo(() => {
    const now = Date.now();
    return messages.filter((m) => m.expiry > now && m.lat !== undefined && m.lon !== undefined);
  }, [messages]);

  const maxRadiusKm = 10; // Visual radius represents 10km

  return (
    <AppShell title="Crisis Radar">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Situational awareness for your immediate area.
        </p>
        
        <div className="flex gap-1 rounded-xl bg-secondary/50 p-1 border border-border">
          <button 
            onClick={() => setView("radar")}
            className={`p-1.5 rounded-lg transition ${view === 'radar' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'}`}
          >
            <Compass className="h-4 w-4" />
          </button>
          <button 
            disabled={!isOnline}
            onClick={() => setView("map")}
            className={`p-1.5 rounded-lg transition ${view === 'map' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground opacity-50'}`}
          >
            <MapIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!coords && error ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-destructive/20 bg-destructive/5 px-6 py-12 text-center text-destructive">
          <AlertCircle className="mb-4 h-8 w-8 opacity-80" />
          <p className="text-sm font-semibold">Location required</p>
          <p className="mt-1 text-xs opacity-80">
            Please enable GPS to use the radar view. NO internet is required.
          </p>
        </div>
      ) : !coords ? (
        <div className="flex animate-pulse flex-col items-center justify-center rounded-3xl border border-border bg-card px-6 py-12 text-center text-muted-foreground">
          <Compass className="mb-4 h-8 w-8 animate-spin-slow opacity-50" />
          <p className="text-sm font-medium uppercase tracking-wider">Acquiring Satellites...</p>
        </div>
  ) : (
        <AnimatePresence mode="wait">
          {view === "map" && isOnline ? (
            <motion.div 
              key="map"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative aspect-square w-full"
            >
               <div ref={mapRef} className="h-full w-full rounded-2xl border border-border bg-card shadow-inner overflow-hidden z-0" />
               <div className="absolute top-2 left-2 pointer-events-none rounded-lg bg-background/90 px-2 py-1 text-[10px] font-bold text-foreground border border-border flex items-center gap-1.5 backdrop-blur-sm z-[1000]">
                 <Layers className="h-3 w-3" />
                 TOPOGRAPHIC MAP
               </div>
            </motion.div>
          ) : (
            <motion.div 
              key="radar"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
            >
        <div className="relative aspect-square w-full overflow-hidden rounded-full border border-border bg-card shadow-inner">
          {/* Radar background grid */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="absolute h-full w-[1px] bg-border/40" />
            <div className="absolute h-[1px] w-full bg-border/40" />
            <div className="absolute h-[50%] w-[50%] rounded-full border border-border/40" />
            <div className="absolute h-[100%] w-[100%] rounded-full border border-border/40" />
          </div>

          <div className="absolute inset-0 flex items-center justify-between px-2 text-[10px] font-bold text-muted-foreground/30 pointer-events-none">
            <span>W</span>
            <span>E</span>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-between py-2 text-[10px] font-bold text-muted-foreground/30 pointer-events-none">
            <span>N</span>
            <span>S</span>
          </div>

          {/* Center Point (User) */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground shadow-[0_0_15px_rgba(255,255,255,0.5)]">
            <Navigation2 className="h-4 w-4 text-background" strokeWidth={3} />
          </div>

          {/* Plotting Signals */}
          {activeWithCoords.map((msg) => {
            const distMeters = calculateDistance(coords.lat, coords.lon, msg.lat!, msg.lon!);
            const distKm = distMeters / 1000;
            const bearing = calculateBearing(coords.lat, coords.lon, msg.lat!, msg.lon!);
            
            // Map 0 -> Center, maxRadiusKm -> Edge (50%)
            const radiusPercent = Math.min((distKm / maxRadiusKm) * 50, 48); // cap at 48% to stay inside
            
            // Convert bearing and radius to X,Y
            const rad = ((bearing - 90) * Math.PI) / 180;
            const left = 50 + radiusPercent * Math.cos(rad);
            const top = 50 + radiusPercent * Math.sin(rad);
            
            const color = getToneColor(msg.type);

            return (
              <motion.div
                key={msg.id}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="absolute flex items-center justify-center"
                style={{ left: `${left}%`, top: `${top}%`, x: "-50%", y: "-50%" }}
              >
                <div 
                  className="absolute animate-ping rounded-full opacity-30" 
                  style={{ width: '40px', height: '40px', backgroundColor: color }} 
                />
                <span className="relative flex h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
                
                <div className="absolute top-4 w-max rounded bg-background/90 px-1.5 py-0.5 text-[8px] font-bold shadow-sm" style={{ color }}>
                  {(distMeters < 1000 ? `${Math.round(distMeters)}m` : `${distKm.toFixed(1)}km`)}
                </div>
              </motion.div>
            );
          })}
        </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {coords && (
        <div className="mt-6 flex flex-col gap-2">
          {activeWithCoords.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-8 text-center text-xs text-muted-foreground">
              No active location signals detected within range.
            </div>
          ) : (
            activeWithCoords.map(msg => {
              const dist = calculateDistance(coords.lat, coords.lon, msg.lat!, msg.lon!);
              return (
                <div key={msg.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${getToneColor(msg.type)}20` }}>
                    <MapPin className="h-4 w-4" style={{ color: getToneColor(msg.type) }} />
                  </div>
                  <div className="flex-1 truncate">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase" style={{ color: getToneColor(msg.type) }}>{msg.type}</span>
                      <span className="text-[10px] text-muted-foreground">{dist < 1000 ? `${Math.round(dist)}m away` : `${(dist/1000).toFixed(1)}km away`}</span>
                    </div>
                    <p className="truncate text-sm font-medium">{msg.content}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </AppShell>
  );
}
