import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { DecodeHintType, BarcodeFormat } from "@zxing/library";
import type { IScannerControls } from "@zxing/browser";
import { AppShell } from "@/components/AppShell";
import { TypeBadge } from "@/components/TypeBadge";
import { decodeMessageFromQR } from "@/lib/qr";
import { formatExpiry, messageStore } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { Camera, ScanLine, CheckCircle2, AlertCircle, X, ImageIcon, Compass, Radio } from "lucide-react";
import { isNearbyOffer, isNearbyPayload } from "@/lib/nearby";
import { NearbyReceive } from "@/components/NearbyReceive";
import { AnimatePresence } from "framer-motion";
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
  const [sosAlert, setSosAlert] = useState(false); // shows flashing SOS overlay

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
    // Rehydrate last successfully decoded payload
    try {
      const raw = localStorage.getItem(LAST_SCAN_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as { msg: Message; savedAt: number };
        if (stored?.msg?.content) {
          setPreview(stored.msg);
          setSavedAt(stored.savedAt);
        }
      }
    } catch {
      /* ignore */
    }
    return () => stopScan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleResult = (text: string) => {
    setRawText(text);

    // Check if this is a NearbyShare WebRTC offer — delegate to NearbyReceive UI
    if (isNearbyOffer(text)) {
      stopScan();
      setNearbyOffer(text);
      setPreview(null);
      setError(null);
      return;
    }

    // Reject other nearby payloads (answers scanned on wrong device)
    if (isNearbyPayload(text)) {
      setError("This QR is a connection response — scan it on the sender's device.");
      stopScan();
      return;
    }

    const decoded = decodeMessageFromQR(text);
    if (decoded) {
      setPreview(decoded);
      setError(null);

      // Show the SOS overlay — user must tap it to dismiss, that tap IS the gesture
      if (decoded.type === "alert") {
        setSosAlert(true);
        vibrateSOS();
      }

      const savedAtTs = Date.now();
      setSavedAt(savedAtTs);
      try {
        localStorage.setItem(
          LAST_SCAN_KEY,
          JSON.stringify({ msg: decoded, savedAt: savedAtTs }),
        );
      } catch {
        /* ignore quota */
      }
    } else {
      setError("Scanned code is not a TURANT message.");
      setPreview(null);
    }
    stopScan();
  };

  const clearLastScan = () => {
    localStorage.removeItem(LAST_SCAN_KEY);
    setPreview(null);
    setSavedAt(null);
    setRawText(null);
    setError(null);
  };

  const startScan = async () => {
    if (scanning) return;
    setError(null);
    setPreview(null);
    setRawText(null);

    // ⚡ Unlock AudioContext during this user-gesture tap
    // so alarm can play later when QR is decoded (no gesture required then)
    await unlockAudio();

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera not available on this device or browser.");
      return;
    }

    try {
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
      hints.set(DecodeHintType.TRY_HARDER, true);

      const reader = new BrowserMultiFormatReader(hints);
      readerRef.current = reader;
      setScanning(true);

      // Prefer back camera on mobile
      const constraints: MediaStreamConstraints = {
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      };

      const controls = await reader.decodeFromConstraints(
        constraints,
        videoRef.current!,
        (result, err) => {
          if (result) handleResult(result.getText());
          // ignore per-frame NotFoundException errors silently
        },
      );
      controlsRef.current = controls;
    } catch (e) {
      const err = e as Error;
      console.error("Scan error:", err);
      if (err.name === "NotAllowedError") {
        setError("Camera permission denied. Enable it in your browser settings.");
      } else if (err.name === "NotFoundError") {
        setError("No camera found on this device.");
      } else {
        setError(err.message || "Failed to start camera.");
      }
      setScanning(false);
    }
  };

  const importFromImage = async (file: File) => {
    setError(null);
    setPreview(null);
    setRawText(null);
    if (scanning) stopScan();

    if (!file.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }

    const url = URL.createObjectURL(file);
    try {
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      const reader = new BrowserMultiFormatReader(hints);
      const result = await reader.decodeFromImageUrl(url);
      handleResult(result.getText());
    } catch (e) {
      console.error("Image decode error:", e);
      setError("No QR code found in this image. Try a clearer photo.");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const save = async () => {
    if (!preview) return;
    const { message, created } = await messageStore.addUnique(preview);
    localStorage.removeItem(LAST_SCAN_KEY);
    if (!created) {
      navigate({ to: "/message/$id", params: { id: message.id }, hash: "duplicate" });
    } else {
      navigate({ to: "/message/$id", params: { id: message.id } });
    }
  };

  return (
    <AppShell title="Scan QR" back>
      {/* ── FLASHING SOS ALERT OVERLAY ─────────────────────────────── */}
      <AnimatePresence>
        {sosAlert && (
          <motion.div
            key="sos-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[300] flex flex-col items-center justify-center bg-destructive"
            style={{ animation: "sosFlash 0.5s step-end infinite" }}
          >
            <style>{`
              @keyframes sosFlash {
                0%, 49% { background-color: #dc2626; }
                50%, 100% { background-color: #7f1d1d; }
              }
            `}</style>

            <motion.div
              animate={{ scale: [1, 1.15, 1] }}
              transition={{ repeat: Infinity, duration: 0.6 }}
              className="mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-white/20"
            >
              <span className="text-6xl">🚨</span>
            </motion.div>

            <p className="text-3xl font-black text-white tracking-widest uppercase mb-2">
              SOS ALERT
            </p>
            <p className="text-sm font-bold text-white/80 uppercase tracking-widest mb-1">
              Emergency Distress Signal Received
            </p>
            <p className="text-xs text-white/60 text-center px-8 mb-10">
              Someone nearby needs immediate assistance. Tap below to acknowledge.
            </p>

            <button
              onClick={() => {
                // This tap IS the user gesture — play alarm now
                playEmergencyAlarm(3).catch(console.warn);
                vibrateSOS();
                setSosAlert(false);
              }}
              className="rounded-2xl bg-white px-10 py-4 text-base font-black text-destructive shadow-2xl uppercase tracking-wider active:scale-95"
            >
              ✓ Acknowledge & Respond
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative aspect-square w-full overflow-hidden rounded-3xl border border-border bg-foreground">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`absolute inset-0 h-full w-full object-cover ${scanning ? "opacity-100" : "opacity-0"}`}
        />

        {!scanning && (
          <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_center,oklch(0.25_0.03_260)_0%,oklch(0.13_0.02_260)_100%)]">
            <Camera className="h-12 w-12 text-muted-foreground/40" strokeWidth={1.5} />
          </div>
        )}

        {/* Crosshair frame */}
        <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-alert/70">
          {["top-0 left-0", "top-0 right-0", "bottom-0 left-0", "bottom-0 right-0"].map((p, i) => (
            <span
              key={i}
              className={`absolute h-6 w-6 border-alert ${p} ${
                i === 0 ? "border-l-4 border-t-4 rounded-tl-2xl" :
                i === 1 ? "border-r-4 border-t-4 rounded-tr-2xl" :
                i === 2 ? "border-l-4 border-b-4 rounded-bl-2xl" :
                "border-r-4 border-b-4 rounded-br-2xl"
              }`}
            />
          ))}
          {scanning && (
            <div className="absolute inset-0 overflow-hidden rounded-2xl">
              <div className="scan-line absolute inset-x-0 h-1/3" />
            </div>
          )}
        </div>

        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-background/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider">
          {scanning ? "Point at QR code…" : "Camera idle"}
        </div>

        {scanning && (
          <button
            onClick={stopScan}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-background/90 text-foreground"
            aria-label="Stop scanning"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
        <button
          onClick={scanning ? stopScan : startScan}
          className="flex items-center justify-center gap-2 rounded-2xl bg-alert py-4 text-base font-bold text-alert-foreground shadow-lg shadow-alert/25 transition active:scale-95"
        >
          <ScanLine className="h-5 w-5" strokeWidth={2.5} />
          {scanning ? "Stop Scanning" : "Start Scan"}
        </button>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center justify-center gap-2 rounded-2xl border-2 border-border bg-card px-4 text-sm font-semibold transition active:scale-95"
          aria-label="Import QR image from gallery"
        >
          <ImageIcon className="h-5 w-5" />
          <span className="hidden sm:inline">Gallery</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) importFromImage(file);
            e.target.value = "";
          }}
        />
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>{error}</p>
            {rawText && (
              <p className="mt-1 break-all font-mono text-xs opacity-70">Raw: {rawText.slice(0, 80)}{rawText.length > 80 ? "…" : ""}</p>
            )}
          </div>
        </div>
      )}

      {/* Nearby share receive panel */}
      <AnimatePresence>
        {nearbyOffer && (
          <div className="mt-4">
            <NearbyReceive
              offerPayload={nearbyOffer}
              onDone={() => setNearbyOffer(null)}
              onCancel={() => setNearbyOffer(null)}
            />
          </div>
        )}
      </AnimatePresence>

      {preview && (
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-6 space-y-3 rounded-2xl border border-border bg-card p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-safe" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {savedAt ? "Last scanned" : "Scanned message"}
              </span>
            </div>
            {savedAt && (
              <button
                onClick={clearLastScan}
                className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground transition hover:text-destructive"
              >
                Clear
              </button>
            )}
          </div>
          <TypeBadge type={preview.type} />
          <p className="text-[15px] leading-relaxed font-medium">{preview.content}</p>
          
          {(preview.lat !== undefined && preview.lon !== undefined) && (
            <div className="flex items-center gap-2 rounded-xl bg-secondary/40 p-2.5">
              <Compass className="h-4 w-4 text-alert" />
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-bold text-foreground truncate">
                  {preview.locationName || "Satellite Coordinates"}
                </p>
                <p className="text-[10px] font-mono text-muted-foreground">
                  {preview.lat.toFixed(5)}, {preview.lon.toFixed(5)}
                </p>
              </div>
            </div>
          )}

          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
             <Radio className="h-3 w-3" />
            {formatExpiry(preview.expiry)}
            {savedAt && <> · scanned {new Date(savedAt).toLocaleTimeString()}</>}
          </p>
          <button
            onClick={save}
            className="mt-2 w-full rounded-xl bg-foreground py-3 text-sm font-bold text-background transition active:scale-95"
          >
            Save Message
          </button>
        </motion.section>
      )}

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Camera access requires HTTPS. On first use, allow camera permission when prompted.
      </p>

      <details className="mt-3 rounded-xl border border-border bg-card/50 p-3 text-xs">
        <summary className="cursor-pointer text-muted-foreground">Paste QR payload manually</summary>
        <PastePayload onDecoded={(d) => { setPreview(d); setError(null); }} onError={setError} />
      </details>
    </AppShell>
  );
}

function PastePayload({
  onDecoded,
  onError,
}: {
  onDecoded: (msg: Message) => void;
  onError: (err: string) => void;
}) {
  const [val, setVal] = useState("");
  return (
    <div className="mt-2 space-y-2">
      <textarea
        rows={3}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder="*** TURANT ALERT ***..."
        className="w-full rounded-lg border border-border bg-background p-2 text-xs font-mono"
      />
      <button
        type="button"
        onClick={() => {
          const decoded = decodeMessageFromQR(val.trim());
          if (decoded) onDecoded(decoded);
          else onError("Invalid TURANT payload.");
        }}
        className="w-full rounded-lg bg-secondary py-2 text-xs font-semibold"
      >
        Decode
      </button>
    </div>
  );
}
