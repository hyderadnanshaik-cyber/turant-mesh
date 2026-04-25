import { useEffect, useRef, useState } from "react";
import { MapPin, Globe, WifiOff } from "lucide-react";

interface Props {
  lat: number;
  lon: number;
  locationName?: string;
}

export function MapPreview({ lat, lon, locationName }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [isOnline, setIsOnline] = useState(window.navigator.onLine);

  useEffect(() => {
    const handleStatus = () => setIsOnline(window.navigator.onLine);
    window.addEventListener("online", handleStatus);
    window.addEventListener("offline", handleStatus);
    return () => {
      window.removeEventListener("online", handleStatus);
      window.removeEventListener("offline", handleStatus);
    };
  }, []);

  const [leafletReady, setLeafletReady] = useState(!!window.L);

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

  useEffect(() => {
    if (!isOnline || !mapRef.current || !leafletReady || !window.L) return;

    const map = window.L.map(mapRef.current, {
      center: [lat, lon],
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
    });

    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);

    const icon = window.L.divIcon({
      className: "custom-div-icon",
      html: `<div style="background-color: #dc2626; width: 12px; height: 12px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 10px rgba(220, 38, 38, 0.5);"></div>`,
      iconSize: [12, 12],
      iconAnchor: [6, 6],
    });

    window.L.marker([lat, lon], { icon }).addTo(map);

    return () => {
      map.remove();
    };
  }, [lat, lon, isOnline, leafletReady]);

  if (!isOnline) {
    return (
      <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-border bg-card">
        {/* Offline Blueprint Map Background */}
        <div className="absolute inset-0 opacity-10" style={{ 
          backgroundImage: 'radial-gradient(circle at 2px 2px, #333 1px, transparent 0)',
          backgroundSize: '20px 20px'
        }} />
        
        <div className="flex h-full flex-col items-center justify-center p-6 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-secondary">
            <WifiOff className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="text-sm font-semibold text-foreground">Maps Offline</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Displaying satellite coordinates only. Detailed topography requires an internet connection.
          </p>
          
          <div className="mt-4 flex flex-col items-center gap-1 rounded-xl bg-secondary/50 px-4 py-2">
            <p className="font-mono text-[11px] font-bold text-alert">
              {lat.toFixed(6)}, {lon.toFixed(6)}
            </p>
            {locationName && (
              <p className="text-[10px] font-medium text-muted-foreground truncate max-w-[200px]">
                {locationName}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative group">
      <div ref={mapRef} className="h-48 w-full rounded-2xl border border-border bg-card z-0 shadow-sm transition group-hover:shadow-md" />
      <div className="absolute top-2 right-2 flex items-center gap-1.5 rounded-full bg-background/90 px-2 py-1 text-[10px] font-bold text-foreground shadow-sm backdrop-blur-sm border border-border pointer-events-none">
        <Globe className="h-3 w-3 text-safe" />
        LIVE MAP
      </div>
    </div>
  );
}

// Add Leaflet to the global namespace for TypeScript
declare global {
  interface Window {
    L: any;
  }
}
