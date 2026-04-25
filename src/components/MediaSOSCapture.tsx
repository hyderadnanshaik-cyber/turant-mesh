/**
 * MediaSOSCapture — 100% offline, zero backend.
 *
 * FIXED:
 * - Camera black screen: video element is always mounted
 * - Native share: Triggered directly in handleSend click event (user gesture)
 * - Pure client-side: Base64 to ArrayBuffer conversion for offline file sharing
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Camera,
  Mic,
  Square,
  Send,
  X,
  Loader2,
  ImageIcon,
  Volume2,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import QRCode from "qrcode";
import { encodeMessageForQR } from "@/lib/qr";
import { Message } from "@/lib/types";

interface CapturePayload {
  imageDataUrl?: string;
  audioBlob?: Blob;
}

interface Props {
  onCapture: (payload: CapturePayload) => Promise<void>;
  onClose: () => void;
}

type Phase =
  | "choose"
  | "camera"
  | "photo-done"
  | "recording"
  | "voice-done"
  | "sending"
  | "error";

const MAX_SECS = 5;

export function MediaSOSCapture({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [phase, setPhase] = useState<Phase>("choose");
  const [image, setImage] = useState<string | null>(null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [countdown, setCountdown] = useState(MAX_SECS);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    return () => {
      stopAllTracks();
      clearTimer();
    };
  }, []);

  function stopAllTracks() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  function clearTimer() {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }

  async function openCamera() {
    setErrorMsg("");
    setPhase("camera");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;

      const vid = videoRef.current;
      if (vid) {
        vid.srcObject = stream;
        await vid.play().catch(console.warn);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || "Could not start camera.");
      setPhase("error");
    }
  }

  function capturePhoto() {
    const vid = videoRef.current;
    const canvas = canvasRef.current;
    if (!vid || !canvas) return;

    const MAX = 800;
    const { videoWidth: vw, videoHeight: vh } = vid;
    const scale = Math.min(MAX / vw, MAX / vh, 1);
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);

    canvas.getContext("2d")!.drawImage(vid, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.6);

    stopAllTracks();
    setImage(dataUrl);
    setPhase("photo-done");
  }

  function retake() {
    setImage(null);
    openCamera();
  }

  async function startRecording() {
    setErrorMsg("");
    chunksRef.current = [];
    setCountdown(MAX_SECS);

    const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm"]
      .find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;

      const rec = new MediaRecorder(stream, { mimeType: mime || undefined });
      recorderRef.current = rec;

      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime || "audio/webm" });
        setAudio(blob);
        stopAllTracks();
        clearTimer();
        setPhase("voice-done");
      };

      rec.start();
      setPhase("recording");

      let remaining = MAX_SECS;
      timerRef.current = setInterval(() => {
        remaining -= 1;
        setCountdown(remaining);
        if (remaining <= 0) stopRecording();
      }, 1000);
    } catch (e: any) {
      setErrorMsg("Microphone access denied.");
      setPhase("error");
    }
  }

  function stopRecording() {
    clearTimer();
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function handleSend() {
    clearTimer();
    setPhase("sending");
    
    // 1. Get GPS quickly (2s limit)
    const pos = await new Promise<GeolocationPosition | null>((res) => {
      navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 2000 });
    });

    const files: File[] = [];
    const lat = pos?.coords.latitude;
    const lon = pos?.coords.longitude;
    
    const contentParts = ["🚨 SOS EMERGENCY: Life-threatening situation."];
    if (image) contentParts.push("Photo evidence attached.");
    if (audio) contentParts.push("Voice memo attached.");
    if (lat)   contentParts.push(`GPS: ${lat.toFixed(5)}, ${lon.toFixed(5)}`);

    // Helper to sync-convert dataUrl to File
    const dataUrlToFile = (dataUrl: string, filename: string, type: string) => {
      const parts = dataUrl.split(",");
      const byteStr = atob(parts[1]);
      const arr = new Uint8Array(byteStr.length);
      for (let i = 0; i < byteStr.length; i++) arr[i] = byteStr.charCodeAt(i);
      return new File([arr], filename, { type });
    };

    // 2. Add Captured Media
    if (image) files.push(dataUrlToFile(image, "sos-photo.jpg", "image/jpeg"));
    if (audio) files.push(new File([audio], "sos-voice.webm", { type: audio.type }));

    // 3. Generate QR Fallback as a file
    try {
      const dummyMsg: Message = {
        id: `sos-${Date.now()}`,
        type: "alert",
        content: contentParts.join(" "),
        timestamp: Date.now(),
        expiry: Date.now() + 24 * 3600_000,
        lat,
        lon,
        locationName: pos ? "GPS Verified" : undefined
      };
      
      const qrPayload = encodeMessageForQR(dummyMsg);
      const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 600, margin: 1 });
      files.push(dataUrlToFile(qrDataUrl, "sos-qr-scan.png", "image/png"));
    } catch (qrErr) {
      console.warn("QR generation failed", qrErr);
    }

    // 4. Instant Share Trigger (MUST be direct response to click)
    if (navigator.share && files.length > 0) {
      try {
        const canShare = (navigator as any).canShare?.({ files }) ?? true;
        await navigator.share({
          title: "🚨 SOS DISTRESS SIGNAL — TURANT",
          text: contentParts.join("\n"),
          files: canShare ? files : undefined,
        });
      } catch (e) {
        console.warn("Native share failed", e);
      }
    } else {
      alert("Sharing not supported on this browser. Evidence saved locally.");
    }

    // 5. Background sync with local database
    onCapture({ imageDataUrl: image ?? undefined, audioBlob: audio ?? undefined }).catch(console.error);
    onClose();
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 40 }}
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 backdrop-blur-sm"
    >
      <div className="w-full max-w-md overflow-hidden rounded-t-3xl border-t border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 animate-ping rounded-full bg-destructive" />
            <span className="text-sm font-black uppercase tracking-widest text-destructive">Media SOS</span>
          </div>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {phase === "choose" && (
            <div className="space-y-3">
              <button onClick={openCamera} className="flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-destructive/30 bg-destructive/5 px-5 py-4 text-left active:scale-95">
                <Camera className="h-7 w-7 text-destructive" />
                <div>
                  <p className="text-sm font-bold">Snap Emergency Photo</p>
                  <p className="text-[11px] text-muted-foreground">Offline Evidence</p>
                </div>
              </button>
              <button onClick={startRecording} className="flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-safe/30 bg-safe/5 px-5 py-4 text-left active:scale-95">
                <Mic className="h-7 w-7 text-safe" />
                <div>
                  <p className="text-sm font-bold">Record Voice SOS (5s)</p>
                  <p className="text-[11px] text-muted-foreground">Audio Proof</p>
                </div>
              </button>
            </div>
          )}

          <div className={phase === "camera" ? "block space-y-3" : "hidden"}>
            <div className="relative overflow-hidden rounded-2xl bg-black aspect-video w-full">
              <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" />
            </div>
            <button onClick={capturePhoto} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive py-3.5 text-sm font-bold text-white shadow-lg active:scale-95">
              <Camera className="h-4 w-4" /> Capture Photo
            </button>
          </div>

          {phase === "photo-done" && image && (
            <div className="space-y-3">
              <img src={image} alt="SOS" className="w-full max-h-52 object-cover rounded-2xl" />
              <div className="grid grid-cols-3 gap-2">
                <button onClick={retake} className="flex items-center justify-center gap-1 rounded-xl bg-secondary py-2.5 text-xs font-semibold active:scale-95"><RotateCcw className="h-3 w-3" /> Retake</button>
                <button onClick={startRecording} className="flex items-center justify-center gap-1 rounded-xl bg-safe/10 text-safe py-2.5 text-xs font-bold active:scale-95"><Mic className="h-3 w-3" /> + Voice</button>
                <button onClick={handleSend} className="flex items-center justify-center gap-1 rounded-xl bg-destructive text-white py-2.5 text-xs font-bold active:scale-95"><Send className="h-3 w-3" /> Send</button>
              </div>
            </div>
          )}

          {phase === "recording" && (
            <div className="flex flex-col items-center gap-5 py-6">
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-destructive/10">
                <div className="absolute inset-0 animate-ping rounded-full bg-destructive/20" />
                <Mic className="h-8 w-8 text-destructive" />
              </div>
              <p className="text-3xl font-black text-destructive">{countdown}s</p>
              <button onClick={stopRecording} className="rounded-xl bg-secondary px-8 py-2 text-sm font-semibold active:scale-95">Stop</button>
            </div>
          )}

          {phase === "voice-done" && (
            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 px-3 py-3">
                <Volume2 className="h-5 w-5 text-safe shrink-0" />
                <div className="flex-1">
                  <p className="text-xs font-bold">Voice SOS Recorded</p>
                  <p className="text-[10px] text-muted-foreground">{MAX_SECS - countdown}s · Ready</p>
                </div>
                <CheckCircle2 className="h-4 w-4 text-safe" />
              </div>
              {image && (
                <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 px-3 py-3">
                  <ImageIcon className="h-5 w-5 text-alert shrink-0" />
                  <div className="flex-1">
                    <p className="text-xs font-bold">Emergency Photo</p>
                    <p className="text-[10px] text-muted-foreground">Captured</p>
                  </div>
                  <CheckCircle2 className="h-4 w-4 text-safe" />
                </div>
              )}
              <button onClick={handleSend} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive py-3.5 text-sm font-bold text-white shadow-lg active:scale-95">
                <Send className="h-4 w-4" /> Send SOS Package
              </button>
            </div>
          )}

          {phase === "sending" && (
            <div className="flex flex-col items-center gap-4 py-10">
              <Loader2 className="h-10 w-10 animate-spin text-destructive" />
              <p className="text-sm font-bold">Opening Share Sheet...</p>
            </div>
          )}

          {phase === "error" && (
            <div className="flex flex-col items-center gap-4 py-8 text-center text-destructive">
              <AlertTriangle className="h-10 w-10" />
              <p className="text-sm font-semibold">{errorMsg}</p>
              <button onClick={() => setPhase("choose")} className="rounded-xl bg-secondary px-6 py-2 text-sm font-semibold text-foreground">Try Again</button>
            </div>
          )}
        </div>
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </motion.div>
  );
}
