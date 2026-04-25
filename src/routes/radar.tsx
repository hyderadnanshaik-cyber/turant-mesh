import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo, useRef } from "react";
import { AppShell } from "@/components/AppShell";
import { useMessages } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { MapPin, Navigation2, Compass, AlertCircle, Map as MapIcon, Layers, Orbit } from "lucide-react";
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
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function calculateBearing(lat1: number, lon1: number, lat2: number, lon2: number) {
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const λ1 = (lon1 * Math.PI) / 180;
  const λ2 = (lon2 * Math.PI) / 180;
  const y = Math.sin(λ2 - λ1) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1);
  return (((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

function getToneColor(type: string) {
  if (type === "alert") return "#ef4444"; // destructive
  if (type === "safe") return "#22c55e"; // safe
  return "#0ea5e9"; // info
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
      if (window.L) { setLeafletReady(true); clearInterval(interval); }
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

    window.L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", 
      { attribution: '&copy; OpenStreetMap contributors &copy; CARTO' }
    ).addTo(map);

    const userIcon = window.L.divIcon({
      className: "user-marker",
      html: `<div style="background-color: #3b82f6; width: 14px; height: 14px; border-radius: 50%; border: 3px solid #1e293b; box-shadow: 0 0 15px rgba(59, 130, 246, 0.8);"></div>`,
      iconSize: [14, 14], iconAnchor: [7, 7],
    });
    window.L.marker([coords.lat, coords.lon], { icon: userIcon }).addTo(map);

    messages.forEach(msg => {
      if (msg.lat === undefined || msg.lon === undefined) return;
      const color = getToneColor(msg.type);
      const icon = window.L.divIcon({
        className: "msg-marker",
        html: `<div style="background-color: ${color}; width: 14px; height: 14px; border-radius: 50%; border: 2px solid #1e293b; box-shadow: 0 0 20px ${color};"></div>`,
        iconSize: [14, 14], iconAnchor: [7, 7],
      });
      window.L.marker([msg.lat, msg.lon], { icon })
        .bindPopup(`<div style="font-family: 'Space Grotesk', sans-serif; background: #0f172a; color: white; padding: 4px; border-radius: 8px;"><strong>${msg.type.toUpperCase()}</strong><br><span style="font-family: 'Inter', sans-serif; font-size: 12px; color: #cbd5e1;">${msg.content}</span></div>`, {
          className: 'dark-popup'
        })
        .addTo(map);
    });

    return () => map.remove();
  }, [view, isOnline, coords, messages, leafletReady]);

  useEffect(() => {
    if (!navigator.geolocation) { setError("Geolocation not supported."); return; }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => { setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude }); setError(null); },
      () => setError("Location access denied or unavailable."),
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const activeWithCoords = useMemo(() => {
    const now = Date.now();
    return messages.filter((m) => m.expiry > now && m.lat !== undefined && m.lon !== undefined);
  }, [messages]);

  const maxRadiusKm = 10;

  return (
    <AppShell title="Live Radar">
      <div className="mb-6 flex items-end justify-between">
        <div>
           <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Tactical View</p>
           <p className="text-sm font-medium text-foreground mt-1">Local area signals</p>
        </div>
        
        <div className="flex gap-1.5 rounded-full bg-secondary/60 p-1.5 border border-border">
          <button 
            onClick={() => setView("radar")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${view === 'radar' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <Orbit className="h-3.5 w-3.5" /> Compass
          </button>
          <button 
            disabled={!isOnline}
            onClick={() => setView("map")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${view === 'map' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground opacity-50'}`}
          >
            <MapIcon className="h-3.5 w-3.5" /> Sat
          </button>
        </div>
      </div>

      {!coords && error ? (
        <div className="flex flex-col items-center justify-center rounded-[2.5rem] border border-destructive/20 bg-destructive/5 px-6 py-16 text-center text-destructive">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10">
            <AlertCircle className="h-8 w-8" />
          </div>
          <p className="font-display text-lg font-black uppercase tracking-tight">GPS Required</p>
          <p className="mt-2 text-sm font-medium opacity-80 max-w-[200px]">
            Please enable location services. No internet is needed.
          </p>
        </div>
      ) : !coords ? (
        <div className="flex flex-col items-center justify-center rounded-[2.5rem] border border-border/50 bg-secondary/20 px-6 py-16 text-center text-muted-foreground">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary/50">
             <Compass className="h-8 w-8 animate-[spin_4s_linear_infinite]" />
          </div>
          <p className="font-display text-lg font-black uppercase tracking-tighter text-foreground">Acquiring Lock</p>
          <p className="mt-2 text-sm font-medium opacity-80">Searching for satellites…</p>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {view === "map" && isOnline ? (
            <motion.div key="map" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} className="relative aspect-square w-full">
               <div ref={mapRef} className="h-full w-full rounded-[2.5rem] border border-white/10 shadow-2xl overflow-hidden z-0" />
               <div className="absolute top-4 left-4 pointer-events-none rounded-xl bg-black/80 px-4 py-2 text-[10px] font-black uppercase tracking-widest text-white border border-white/20 flex items-center gap-2 backdrop-blur-md z-[1000]">
                 <Layers className="h-3.5 w-3.5 text-safe" /> Tactical Map
               </div>
            </motion.div>
          ) : (
            <motion.div key="radar" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }}>
              <div className="relative aspect-square w-full overflow-hidden rounded-full border-[2px] border-border bg-[hsl(225,25%,4%)] shadow-2xl">
                {/* Radar Sweeper */}
                <div className="absolute left-1/2 top-1/2 w-1/2 h-[2px] origin-left bg-gradient-to-r from-transparent via-safe/40 to-safe animate-[spin_4s_linear_infinite] pointer-events-none z-10" />
                
                {/* Background grid */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="absolute h-full w-[1px] bg-border/40" />
                  <div className="absolute h-[1px] w-full bg-border/40" />
                  <div className="absolute h-[50%] w-[50%] rounded-full border border-border/40" />
                  <div className="absolute h-[80%] w-[80%] rounded-full border border-border/20" />
                </div>

                <div className="absolute inset-0 flex items-center justify-between px-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground/30 pointer-events-none">
                  <span>W</span><span>E</span>
                </div>
                <div className="absolute inset-0 flex flex-col items-center justify-between py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground/30 pointer-events-none">
                  <span>N</span><span>S</span>
                </div>

                {/* Center Point (User) */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500 shadow-[0_0_20px_rgba(59,130,246,0.6)] z-20 flex h-4 w-4 items-center justify-center">
                   <div className="h-1.5 w-1.5 bg-white rounded-full animate-pulse" />
                </div>

                {/* Plotting Signals */}
                {activeWithCoords.map((msg) => {
                  const distMeters = calculateDistance(coords.lat, coords.lon, msg.lat!, msg.lon!);
                  const distKm = distMeters / 1000;
                  const bearing = calculateBearing(coords.lat, coords.lon, msg.lat!, msg.lon!);
                  
                  const radiusPercent = Math.min((distKm / maxRadiusKm) * 50, 48); 
                  const rad = ((bearing - 90) * Math.PI) / 180;
                  const left = 50 + radiusPercent * Math.cos(rad);
                  const top = 50 + radiusPercent * Math.sin(rad);
                  const color = getToneColor(msg.type);

                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="absolute flex items-center justify-center z-20"
                      style={{ left: `${left}%`, top: `${top}%`, x: "-50%", y: "-50%" }}
                    >
                      <div className="absolute animate-ping rounded-full opacity-40" style={{ width: '30px', height: '30px', backgroundColor: color }} />
                      <span className="relative flex h-3.5 w-3.5 rounded-full border-[2px] border-[hsl(225,25%,4%)]" style={{ backgroundColor: color, boxShadow: `0 0 15px ${color}` }} />
                      <div className="absolute top-5 w-max rounded-md bg-secondary/90 px-2 py-1 text-[9px] font-black tracking-widest uppercase shadow-xl backdrop-blur-sm" style={{ color }}>
                        {distMeters < 1000 ? `${Math.round(distMeters)}M` : `${distKm.toFixed(1)}KM`}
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
        <div className="mt-8 flex flex-col gap-3">
          {activeWithCoords.length === 0 ? (
            <div className="rounded-2xl border flex items-center gap-3 border-border/50 bg-secondary/30 px-5 py-6 text-xs text-muted-foreground font-medium">
               <Compass className="h-5 w-5 opacity-40" /> No nearby beacons detected.
            </div>
          ) : (
            activeWithCoords.map(msg => {
              const dist = calculateDistance(coords.lat, coords.lon, msg.lat!, msg.lon!);
              const color = getToneColor(msg.type);
              return (
                <div key={msg.id} className="group relative flex items-center gap-4 overflow-hidden rounded-[1.5rem] border border-border bg-secondary/40 p-4 transition-all hover:bg-secondary">
                  <div className="absolute left-0 top-0 bottom-0 w-[4px]" style={{ backgroundColor: color }} />
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-background border border-border/50 shadow-sm relative">
                    <MapPin className="h-5 w-5" style={{ color }} />
                     <div className="absolute inset-0 rounded-xl opacity-20" style={{ backgroundColor: color }} />
                  </div>
                  <div className="flex-1 truncate">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-black uppercase tracking-[0.2em]" style={{ color }}>{msg.type}</span>
                      <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">{dist < 1000 ? `${Math.round(dist)}M AWAY` : `${(dist/1000).toFixed(1)}KM AWAY`}</span>
                    </div>
                    <p className="truncate text-[13px] font-medium text-foreground">{msg.content}</p>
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
