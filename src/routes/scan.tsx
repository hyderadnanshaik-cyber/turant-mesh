import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { DecodeHintType, BarcodeFormat } from "@zxing/library";
import type { IScannerControls } from "@zxing/browser";
import { AppShell } from "@/components/AppShell";
import { decodeMessageFromQR } from "@/lib/qr";
import { messageStore } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { ScanLine, CheckCircle2, AlertCircle, ImageIcon, Compass, AlertTriangle, Info, CheckCircle, Mic, FileAudio, UserCheck } from "lucide-react";
import { isNearbyOffer, isNearbyPayload } from "@/lib/nearby";
import { NearbyReceive } from "@/components/NearbyReceive";
import { vibrateSOS, unlockAudio } from "@/lib/sound";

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
  alert: { icon: AlertTriangle, color: "text-destructive", bg: "bg-destructive/10 border-destructive/20" },
  info: { icon: Info, color: "text-info", bg: "bg-info/10 border-info/20" },
  safe: { icon: CheckCircle, color: "text-safe", bg: "bg-safe/10 border-safe/20" },
  ack: { icon: UserCheck, color: "text-safe", bg: "bg-safe/10 border-safe/20" },
};

// ── Portal SOS overlay ──────────────────────────────────────────────────
function SOSOverlay({ onDismiss }: { onDismiss: () => void }) {
  return createPortal(
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 99999,
        backgroundColor: "rgba(0,0,0,0.97)",
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        padding: "24px", touchAction: "none",
      }}
    >
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, rgba(220,38,38,0.35) 0%, transparent 70%)" }} />
      <div style={{ position: "relative", width: 96, height: 96, backgroundColor: "#dc2626", borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 24, boxShadow: "0 0 40px rgba(220,38,38,0.8)" }}>
        <AlertTriangle size={48} color="white" strokeWidth={3} />
      </div>
      <h1 style={{ color: "white", fontSize: 40, fontWeight: 900, letterSpacing: 8, marginBottom: 8, textAlign: "center" }}>SOS ALERT</h1>
      <p style={{ color: "#ef4444", fontSize: 13, fontWeight: 700, letterSpacing: 4, textTransform: "uppercase", marginBottom: 48, textAlign: "center" }}>Distress Signal Intercepted</p>
      <button
        style={{ position: "relative", zIndex: 100000, width: "100%", maxWidth: 320, padding: "20px 32px", backgroundColor: "#dc2626", color: "white", fontSize: 16, fontWeight: 900, fontFamily: "inherit", letterSpacing: 4, textTransform: "uppercase", border: "none", borderRadius: 20, cursor: "pointer", boxShadow: "0 0 30px rgba(220,38,38,0.6)", WebkitTapHighlightColor: "transparent", touchAction: "manipulation" }}
        onPointerDown={(e) => { e.stopPropagation(); onDismiss(); }}
      >
        ACKNOWLEDGE
      </button>
    </div>,
    document.body
  );
}

// ── Helper: file → base64 data URL ──────────────────────────────────────
function fileToDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onloadend = () => res(reader.result as string);
    reader.onerror = rej;
    reader.readAsDataURL(file);
  });
}

// ────────────────────────────────────────────────────────────────────────
function ScanPage() {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const processingRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [preview, setPreview] = useState<Message | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string | null>(null);
  const [nearbyOffer, setNearbyOffer] = useState<string | null>(null);
  const [sosAlert, setSosAlert] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  // Attached media state — filled from the image or a separately picked audio
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedAudio, setAttachedAudio] = useState<string | null>(null);

  const stopScan = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    const stream = videoRef.current?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  };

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

  const handleResult = (text: string, imageDataUrl?: string) => {
    if (processingRef.current) return;
    processingRef.current = true;
    stopScan();
    setRawText(text);

    if (isNearbyOffer(text)) { setNearbyOffer(text); setPreview(null); setError(null); return; }
    if (isNearbyPayload(text)) { setError("This QR is a connection response. Scan it on the sender's device."); return; }

    const decoded = decodeMessageFromQR(text);
    if (decoded) {
      setPreview(decoded);
      setError(null);
      // If decoded from image, keep the image attached so receiver also gets the photo
      if (imageDataUrl) setAttachedImage(imageDataUrl);
      if (decoded.type === "alert") { setSosAlert(true); vibrateSOS(); }
      const ts = Date.now();
      setSavedAt(ts);
      try { localStorage.setItem(LAST_SCAN_KEY, JSON.stringify({ msg: decoded, savedAt: ts })); } catch {}
    } else {
      setError("Not a recognized TURANT payload.");
      setPreview(null);
      processingRef.current = false;
    }
  };

  const clearLastScan = () => {
    localStorage.removeItem(LAST_SCAN_KEY);
    setPreview(null); setSavedAt(null); setRawText(null); setError(null);
    setAttachedImage(null); setAttachedAudio(null);
    processingRef.current = false;
  };

  const startScan = async () => {
    if (scanning) return;
    setError(null); setPreview(null); setRawText(null);
    setAttachedImage(null); setAttachedAudio(null);
    processingRef.current = false;
    await unlockAudio();
    if (!navigator.mediaDevices?.getUserMedia) { setError("Camera not available on this device."); return; }
    try {
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      const reader = new BrowserMultiFormatReader(hints);
      readerRef.current = reader;
      setScanning(true);
      const controls = await reader.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: "environment" } } },
        videoRef.current!,
        (result) => { if (result) handleResult(result.getText()); }
      );
      controlsRef.current = controls;
    } catch (e) {
      const err = e as Error;
      if (err.name === "NotAllowedError") setError("Camera permission denied.");
      else if (err.name === "NotFoundError") setError("No camera found.");
      else setError(err.message || "Camera start failed.");
      setScanning(false);
    }
  };

  // Import fused image from gallery — decode QR AND keep the image
  const importFromImage = async (file: File) => {
    setError(null); setPreview(null); setRawText(null);
    setAttachedImage(null); setAttachedAudio(null);
    processingRef.current = false;
    if (scanning) stopScan();
    if (!file.type.startsWith("image/")) { setError("Please select an image file."); return; }

    const url = URL.createObjectURL(file);
    try {
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      const reader = new BrowserMultiFormatReader(hints);
      const result = await reader.decodeFromImageUrl(url);
      // Convert the image file to base64 so we can store it too
      const imageDataUrl = await fileToDataUrl(file);
      handleResult(result.getText(), imageDataUrl);
    } catch {
      setError("No QR found in image. Try a clearer photo.");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  // Pick the voice file that was received alongside the image
  const attachAudioFile = async (file: File) => {
    if (!file.type.startsWith("audio/") && !file.name.endsWith(".webm") && !file.name.endsWith(".mp4") && !file.name.endsWith(".aac")) {
      setError("Please select the audio file (.webm / .mp4).");
      return;
    }
    setError(null);
    const dataUrl = await fileToDataUrl(file);
    setAttachedAudio(dataUrl);
  };

  // Save with all attached evidence
  const save = async () => {
    if (!preview) return;
    const msgWithMedia: Message = {
      ...preview,
      imageData: attachedImage ?? preview.imageData,
      audioData: attachedAudio ?? preview.audioData,
    };
    const { message, created } = await messageStore.addUnique(msgWithMedia);
    localStorage.removeItem(LAST_SCAN_KEY);
    navigate({ to: "/message/$id", params: { id: message.id }, hash: !created ? "duplicate" : undefined });
  };

  return (
    <AppShell title="Scan Feed" back>
      {sosAlert && <SOSOverlay onDismiss={() => setSosAlert(false)} />}

      {/* ── SCANNER VIEWPORT ── */}
      <div className="relative aspect-square w-full bg-black overflow-hidden rounded-[2.5rem] border border-border shadow-2xl">
        <video ref={videoRef} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${scanning ? "opacity-100" : "opacity-0"}`} />
        {!scanning && (
          <div className="absolute inset-0 flex items-center justify-center bg-secondary/20">
            <ScanLine className="h-12 w-12 text-muted-foreground/30" strokeWidth={1.5} />
          </div>
        )}
        <div className="pointer-events-none absolute inset-8">
          {["top-0 left-0 border-t-2 border-l-2 rounded-tl-xl","top-0 right-0 border-t-2 border-r-2 rounded-tr-xl","bottom-0 left-0 border-b-2 border-l-2 rounded-bl-xl","bottom-0 right-0 border-b-2 border-r-2 rounded-br-xl"].map((cls, i) => (
            <div key={i} className={`absolute h-8 w-8 border-white/50 ${cls}`} />
          ))}
          {scanning && <div className="absolute inset-0 overflow-hidden"><div className="scan-line" /></div>}
        </div>
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 backdrop-blur-md px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-white">
          {scanning ? "Align Payload in view" : "Optics Offline"}
        </div>
      </div>

      {/* ── ACTION BUTTONS ── */}
      <div className="mt-5 grid grid-cols-[1fr_auto] gap-3">
        <button onClick={scanning ? stopScan : startScan} className="flex items-center justify-center gap-2 rounded-2xl bg-foreground py-4 text-xs font-black uppercase tracking-widest text-background shadow-xl transition-all active:scale-95">
          <ScanLine className="h-4 w-4" /> {scanning ? "Stop Linking" : "Start Optical Link"}
        </button>
        <button onClick={() => imageInputRef.current?.click()} className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-secondary/50 px-5 text-[10px] font-black uppercase tracking-widest text-foreground transition hover:bg-secondary active:scale-95">
          <ImageIcon className="h-4 w-4" /> Gallery
        </button>
        <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importFromImage(f); e.target.value = ""; }} />
        <input ref={audioInputRef} type="file" accept="audio/*,.webm,.mp4,.aac,.ogg" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) attachAudioFile(f); e.target.value = ""; }} />
      </div>

      {error && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl bg-destructive/10 border border-destructive/20 p-4 text-xs font-bold text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" /><p>{error}</p>
        </div>
      )}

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
          <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-8 rounded-3xl border border-border bg-secondary/30 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-safe rounded-full bg-safe/10" />
                <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/80">Decode Complete</span>
              </div>
              {savedAt && <button onClick={clearLastScan} className="text-[9px] font-black uppercase tracking-widest text-muted-foreground hover:text-destructive transition-all">Clear</button>}
            </div>

            <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 ${T.bg}`}>
              <Icon className={`h-3 w-3 ${T.color}`} strokeWidth={3} />
              <span className={`text-[10px] font-black uppercase tracking-widest ${T.color}`}>{preview.type}</span>
            </div>

            <p className="text-[15px] font-medium leading-relaxed text-foreground">{preview.content}</p>

            {(preview.lat !== undefined && preview.lon !== undefined) && (
              <div className="flex items-center gap-3 rounded-2xl bg-secondary/80 p-3 border border-border">
                <Compass className="h-5 w-5 text-safe" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-foreground truncate">{preview.locationName || "GPS Fix"}</p>
                  <p className="text-[10px] font-mono font-bold tracking-widest text-muted-foreground/80">{preview.lat.toFixed(5)}, {preview.lon.toFixed(5)}</p>
                </div>
              </div>
            )}

            {/* ── Attached Evidence Preview ── */}
            {attachedImage && (
              <div className="overflow-hidden rounded-2xl border border-white/10 shadow-lg">
                <img src={attachedImage} alt="Scanned evidence" className="w-full h-auto object-cover" />
              </div>
            )}

            {/* ── Audio Attach Panel: shown when QR decoded but no audio yet ── */}
            {!attachedAudio ? (
              <button
                onClick={() => audioInputRef.current?.click()}
                className="w-full flex items-center gap-3 rounded-2xl border-2 border-dashed border-safe/30 bg-safe/5 p-4 text-left transition-all hover:bg-safe/10 active:scale-95"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-safe/10 text-safe">
                  <FileAudio className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-safe">Attach Voice Packet</p>
                  <p className="text-[9px] font-medium text-muted-foreground mt-0.5">Tap to import the .webm / .mp4 audio file received with this QR</p>
                </div>
              </button>
            ) : (
              <div className="flex flex-col gap-3 rounded-2xl bg-black/40 p-4 border border-white/5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-safe/10 text-safe">
                    <Mic className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <p className="text-[10px] font-black uppercase tracking-widest text-safe">Voice Packet Attached ✓</p>
                    <div className="mt-1 flex gap-1 items-end h-3">
                      {[1,3,5,4,6,2,5,3,4,6,2].map((h, i) => (
                        <div key={i} className="w-1 bg-safe/40 rounded-full animate-pulse" style={{ height: `${h * 15}%`, animationDelay: `${i * 0.1}s` }} />
                      ))}
                    </div>
                  </div>
                  <button onClick={() => setAttachedAudio(null)} className="text-[9px] font-black uppercase text-muted-foreground hover:text-destructive transition-all">Remove</button>
                </div>
                <audio controls src={attachedAudio} className="w-full h-10 opacity-80" />
              </div>
            )}

            <div className="border-t border-border/50 pt-4">
              <button onClick={save} className="w-full rounded-2xl bg-foreground py-4 text-xs font-black uppercase tracking-widest text-background transition-all active:scale-95 shadow-xl">
                {attachedAudio ? "Save with Voice Evidence" : "Append to Radar"}
              </button>
            </div>
          </motion.section>
        );
      })()}

      <details className="mt-8 rounded-2xl border border-border bg-secondary/20 p-4">
        <summary className="cursor-pointer text-[10px] font-black uppercase tracking-widest text-muted-foreground">Manual Decoder Entry</summary>
        <div className="mt-3 space-y-3">
          <textarea onChange={(e) => setRawText(e.target.value)} placeholder="Paste base64 payload..." className="w-full rounded-xl border border-border bg-background p-3 text-[10px] font-mono text-muted-foreground outline-none" rows={3} />
          <button onClick={() => { const d = decodeMessageFromQR(rawText || ""); if (d) { setPreview(d); setError(null); } else setError("Invalid payload"); }} className="w-full rounded-xl bg-secondary py-3 text-[10px] font-black uppercase tracking-widest text-foreground transition-all hover:bg-secondary/80 active:scale-95">
            Decrypt Payload
          </button>
        </div>
      </details>
    </AppShell>
  );
}
