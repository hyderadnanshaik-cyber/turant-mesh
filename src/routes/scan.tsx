import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { DecodeHintType, BarcodeFormat } from "@zxing/library";
import type { IScannerControls } from "@zxing/browser";
import { AppShell } from "@/components/AppShell";
import { decodeMessageFromQR } from "@/lib/qr";
import { formatExpiry, messageStore } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { Camera, ScanLine, CheckCircle2, AlertCircle, X, ImageIcon, Compass, Radio, AlertTriangle, Info, CheckCircle } from "lucide-react";
import { isNearbyOffer, isNearbyPayload } from "@/lib/nearby";
import { NearbyReceive } from "@/components/NearbyReceive";
import { playEmergencyAlarm, vibrateSOS, unlockAudio } from "@/lib/sound";

export const Route = createFileRoute("/scan")({
  head: () => ({
    meta: [
      { title: "Scan QR — TURANT" },
      { name: "description", content: "Scan a nearby TURANT QR code to receive an offline message." },
    ],
  }),
  component: ScanPage,
});

const LAST_SCAN_KEY = "turant.lastScan.v2";

const TYPE_MAP = {
  alert: { icon: AlertTriangle, color: "text-destructive", bg: "bg-destructive/10 border-destructive/20", glow: "glow-red" },
  info: { icon: Info, color: "text-info", bg: "bg-info/10 border-info/20", glow: "glow-blue" },
  safe: { icon: CheckCircle, color: "text-safe", bg: "bg-safe/10 border-safe/20", glow: "glow-green" },
};

function ScanPage() {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [scanning, setScanning] = useState(false);
  const [preview, setPreview] = useState<Message | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string | null>(null);
  const [nearbyOffer, setNearbyOffer] = useState<string | null>(null);
  const [sosAlert, setSosAlert] = useState(false);

  const stopScan = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    const stream = videoRef.current?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  };

  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LAST_SCAN_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as { msg: Message; savedAt: number };
        if (stored?.msg?.content) {
          setPreview(stored.msg);
          setSavedAt(stored.savedAt);
        }
      }
    } catch {}
    return () => stopScan();
  }, []);

  const processingRef = useRef(false);

  const handleResult = (text: string) => {
    if (processingRef.current) return;
    processingRef.current = true;
    
    stopScan();
    setRawText(text);

    if (isNearbyOffer(text)) {
      setNearbyOffer(text);
      setPreview(null);
      setError(null);
      return;
    }

    if (isNearbyPayload(text)) {
      setError("This QR is a connection response. Scan it on the sender's device.");
      return;
    }

    const decoded = decodeMessageFromQR(text);
    if (decoded) {
      setPreview(decoded);
      setError(null);

      if (decoded.type === "alert") {
        setSosAlert(true);
        vibrateSOS();
      }

      const savedAtTs = Date.now();
      setSavedAt(savedAtTs);
      try {
        localStorage.setItem(LAST_SCAN_KEY, JSON.stringify({ msg: decoded, savedAt: savedAtTs }));
      } catch {}
    } else {
      setError("Not a recognized TURANT payload.");
      setPreview(null);
      processingRef.current = false; // allow retry if failed
    }
  };

  const clearLastScan = () => {
    localStorage.removeItem(LAST_SCAN_KEY);
    setPreview(null);
    setSavedAt(null);
    setRawText(null);
    setError(null);
    processingRef.current = false;
  };

  const startScan = async () => {
    if (scanning) return;
    setError(null);
    setPreview(null);
    setRawText(null);
    processingRef.current = false;

    await unlockAudio();

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera not available on this device.");
      return;
    }

    try {
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
      hints.set(DecodeHintType.TRY_HARDER, true);

      const reader = new BrowserMultiFormatReader(hints);
      readerRef.current = reader;
      setScanning(true);

      const constraints: MediaStreamConstraints = {
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      };

      const controls = await reader.decodeFromConstraints(constraints, videoRef.current!, (result) => {
        if (result) handleResult(result.getText());
      });
      controlsRef.current = controls;
    } catch (e) {
      const err = e as Error;
      if (err.name === "NotAllowedError") setError("Camera permission denied.");
      else if (err.name === "NotFoundError") setError("No camera found.");
      else setError(err.message || "Camera start failed.");
      setScanning(false);
    }
  };

  const importFromImage = async (file: File) => {
    setError(null); setPreview(null); setRawText(null);
    if (scanning) stopScan();
    if (!file.type.startsWith("image/")) { setError("Please select an image file."); return; }

    const url = URL.createObjectURL(file);
    try {
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      const reader = new BrowserMultiFormatReader(hints);
      const result = await reader.decodeFromImageUrl(url);
      handleResult(result.getText());
    } catch {
      setError("No QR found. Try a clearer image.");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const save = async () => {
    if (!preview) return;
    const { message, created } = await messageStore.addUnique(preview);
    localStorage.removeItem(LAST_SCAN_KEY);
    navigate({ to: "/message/$id", params: { id: message.id }, hash: !created ? "duplicate" : undefined });
  };

  return (
    <AppShell title="Scan Feed" back>
      {/* ── SOS ALERT OVERLAY ── */}
      <AnimatePresence>
        {sosAlert && (
          <motion.div
            key="sos-overlay"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[500] flex flex-col items-center justify-center p-6"
            style={{ backgroundColor: "hsla(0,0%,0%,0.95)", backdropFilter: "blur(20px)" }}
          >
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,theme(colors.destructive/0.4),transparent_70%)] animate-pulse" />
            
            <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 0.6 }} className="mb-6 flex h-24 w-24 items-center justify-center rounded-2xl bg-destructive text-white glow-red shadow-2xl">
              <AlertTriangle className="h-10 w-10" strokeWidth={3} />
            </motion.div>

            <h2 className="text-4xl font-black text-white tracking-widest uppercase mb-2">SOS ALERT</h2>
            <p className="text-sm font-bold text-destructive uppercase tracking-widest mb-8 text-center">
              Distress Signal Intercepted
            </p>

            <button
              onClick={() => {
                console.log("SOS DISMISSED");
                setSosAlert(false);
              }}
              className="mt-6 w-full max-w-xs cursor-pointer rounded-[1.5rem] bg-destructive px-8 py-5 text-base font-black text-white uppercase tracking-widest glow-red transition-all active:scale-95 shadow-2xl"
            >
              Acknowledge Alert
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── SCANNER VIEWPORT ── */}
      <div className="relative aspect-square w-full bg-black overflow-hidden rounded-[2.5rem] border border-border shadow-2xl">
        <video ref={videoRef} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${scanning ? "opacity-100" : "opacity-0"}`} />

        {!scanning && (
          <div className="absolute inset-0 flex items-center justify-center bg-secondary/20">
            <ScanLine className="h-12 w-12 text-muted-foreground/30" strokeWidth={1.5} />
          </div>
        )}

        <div className="pointer-events-none absolute inset-8">
          {[
            "top-0 left-0 border-t-2 border-l-2 rounded-tl-xl",
            "top-0 right-0 border-t-2 border-r-2 rounded-tr-xl",
            "bottom-0 left-0 border-b-2 border-l-2 rounded-bl-xl",
            "bottom-0 right-0 border-b-2 border-r-2 rounded-br-xl"
          ].map((cls, i) => (
            <div key={i} className={`absolute h-8 w-8 border-white/50 ${cls}`} />
          ))}

          {scanning && (
            <div className="absolute inset-0 overflow-hidden">
               <div className="scan-line" />
            </div>
          )}
        </div>

        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 backdrop-blur-md px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-white">
          {scanning ? "Align Payload in view" : "Optics Offline"}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-[1fr_auto] gap-3">
        <button
          onClick={scanning ? stopScan : startScan}
          className="flex items-center justify-center gap-2 rounded-2xl bg-foreground py-4 text-xs font-black uppercase tracking-widest text-background shadow-xl transition-all active:scale-95"
        >
          <ScanLine className="h-4 w-4" /> {scanning ? "Stop Linking" : "Start Optical Link"}
        </button>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-secondary/50 px-5 text-[10px] font-black uppercase tracking-widest text-foreground transition hover:bg-secondary active:scale-95"
        >
          <ImageIcon className="h-4 w-4" /> Gallery
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importFromImage(f); e.target.value = ""; }} />
      </div>

      {error && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl bg-destructive/10 border border-destructive/20 p-4 text-xs font-bold text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* ── NEARBY RECEIVE PANEL ── */}
      <AnimatePresence>
        {nearbyOffer && (
          <div className="mt-6">
            <NearbyReceive offerPayload={nearbyOffer} onDone={() => setNearbyOffer(null)} onCancel={() => setNearbyOffer(null)} />
          </div>
        )}
      </AnimatePresence>

      {/* ── DECODED PREVIEW ── */}
      {preview && (() => {
        const T = TYPE_MAP[preview.type];
        const Icon = T.icon;
        
        return (
          <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-8 rounded-3xl border border-border bg-secondary/30 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-safe glow-green rounded-full bg-safe/10" />
                <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/80">Decode Complete</span>
              </div>
              {savedAt && (
                <button onClick={clearLastScan} className="text-[9px] font-black uppercase tracking-widest text-muted-foreground hover:text-destructive transition-all">Clear</button>
              )}
            </div>

            <div className={`mb-3 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 ${T.bg}`}>
              <Icon className={`h-3 w-3 ${T.color}`} strokeWidth={3} />
              <span className={`text-[10px] font-black uppercase tracking-widest ${T.color}`}>{preview.type}</span>
            </div>

            <p className="text-[15px] font-medium leading-relaxed text-foreground mb-4">{preview.content}</p>

            {(preview.lat !== undefined && preview.lon !== undefined) && (
              <div className="mb-4 flex items-center gap-3 rounded-2xl bg-secondary/80 p-3 border border-border">
                <Compass className="h-5 w-5 text-safe" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-foreground truncate">{preview.locationName || "GPS Fix"}</p>
                  <p className="text-[10px] font-mono font-bold tracking-widest text-muted-foreground/80">{preview.lat.toFixed(5)}, {preview.lon.toFixed(5)}</p>
                </div>
              </div>
            )}

            <div className="border-t border-border/50 pt-4 flex flex-col gap-3">
               <button onClick={save} className="w-full rounded-2xl bg-foreground py-4 text-xs font-black uppercase tracking-widest text-background transition-all active:scale-95 shadow-xl">
                 Append to Radar
               </button>
            </div>
          </motion.section>
        )
      })()}

      <details className="mt-8 rounded-2xl border border-border bg-secondary/20 p-4">
        <summary className="cursor-pointer text-[10px] font-black uppercase tracking-widest text-muted-foreground">Manual Decoder Entry</summary>
        <div className="mt-3 space-y-3">
          <textarea
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste base64 payload..."
            className="w-full rounded-xl border border-border bg-background p-3 text-[10px] font-mono text-muted-foreground outline-none"
            rows={3}
          />
          <button
            onClick={() => { const d = decodeMessageFromQR(rawText || ""); if(d){ setPreview(d); setError(null); }else setError("Invalid payload"); }}
            className="w-full rounded-xl bg-secondary py-3 text-[10px] font-black uppercase tracking-widest text-foreground transition-all hover:bg-secondary/80 active:scale-95"
          >
            Decrypt Payload
          </button>
        </div>
      </details>
    </AppShell>
  );
}
