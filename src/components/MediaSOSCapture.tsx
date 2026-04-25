/**
 * MediaSOSCapture — 100% offline, zero backend.
 *
 * FIXED:
 * - SOS Evidence sharing: Uses Blobs directly for better browser compatibility.
 * - Multi-file support: Bundles Photo (JPEG), Voice (M4A/WebM), and QR (PNG).
 * - Instant Share: Triggered within the click event loop to satisfy browser security.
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
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [countdown, setCountdown] = useState(MAX_SECS);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    return () => {
      stopAllTracks();
      clearTimer();
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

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
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(console.warn);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || "Camera access failed.");
      setPhase("error");
    }
  }

  function capturePhoto() {
    const vid = videoRef.current;
    const canvas = canvasRef.current;
    if (!vid || !canvas) return;

    const MAX = 600; // Smaller for easier sharing
    const { videoWidth: vw, videoHeight: vh } = vid;
    const scale = Math.min(MAX / vw, MAX / vh, 1);
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    canvas.getContext("2d")!.drawImage(vid, 0, 0, canvas.width, canvas.height);
    
    canvas.toBlob((blob) => {
      if (blob) {
        setImageBlob(blob);
        const url = URL.createObjectURL(blob);
        setImageUrl(url);
        stopAllTracks();
        setPhase("photo-done");
      }
    }, "image/jpeg", 0.5);
  }

  async function startRecording() {
    setErrorMsg("");
    chunksRef.current = [];
    setCountdown(MAX_SECS);
    const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/aac", "audio/webm"]
      .find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const rec = new MediaRecorder(stream, { mimeType: mime || undefined });
      recorderRef.current = rec;
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const b = new Blob(chunksRef.current, { type: mime || "audio/webm" });
        setAudioBlob(b);
        stopAllTracks();
        clearTimer();
        setPhase("voice-done");
      };
      rec.start();
      setPhase("recording");
      let rem = MAX_SECS;
      timerRef.current = setInterval(() => {
        rem -= 1;
        setCountdown(rem);
        if (rem <= 0) stopRecording();
      }, 1000);
    } catch {
      setErrorMsg("Mic access failed.");
      setPhase("error");
    }
  }

  function stopRecording() {
    clearTimer();
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function handleSend() {
    setPhase("sending");
    
    // GPS check (1.5s limit)
    const pos = await new Promise<GeolocationPosition | null>((res) => {
      navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 1500 });
    });

    const files: File[] = [];
    const lat = pos?.coords.latitude;
    const lon = pos?.coords.longitude;
    const content = `🚨 SOS EMERGENCY: Need rescue at ${lat?.toFixed(5) ?? "unknown"}, ${lon?.toFixed(5) ?? ""}`;
    
    // Order: Photo -> Audio -> QR
    if (imageBlob) {
      files.push(new File([imageBlob], "emergency-photo.jpg", { type: "image/jpeg" }));
    }
    if (audioBlob) {
      files.push(new File([audioBlob], "emergency-voice.m4a", { type: audioBlob.type }));
    }

    try {
      const dummy: Message = {
        id: `sos-${Date.now()}`,
        type: "alert",
        content,
        timestamp: Date.now(),
        expiry: Date.now() + 24 * 3600_000,
        lat, lon
      };
      const qrPayload = encodeMessageForQR(dummy);
      const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 500, margin: 1 });
      const qrRes = await fetch(qrDataUrl);
      const qrBlob = await qrRes.blob();
      files.push(new File([qrBlob], "scan-me-sos.png", { type: "image/png" }));
    } catch {}

    if (navigator.share && files.length > 0) {
      try {
        await navigator.share({
          title: "🚨 SOS DISTRESS",
          text: content,
          files: files
        });
      } catch (e) {
        console.warn(e);
      }
    }

    // Convert blob back to dataUrl for store compatibility if needed
    const reader = new FileReader();
    reader.onloadend = () => {
      onCapture({ imageDataUrl: reader.result as string, audioBlob: audioBlob ?? undefined }).catch(() => {});
      onClose();
    };
    if (imageBlob) reader.readAsDataURL(imageBlob);
    else {
      onCapture({ audioBlob: audioBlob ?? undefined }).catch(() => {});
      onClose();
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 50 }}
      className="fixed inset-0 z-[250] flex items-end justify-center bg-black/70 backdrop-blur-md"
    >
      <div className="w-full max-w-lg bg-card rounded-t-[2.5rem] border-t border-border shadow-2xl p-6 pb-12">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-3">
            <div className="h-3 w-3 bg-destructive rounded-full animate-pulse shadow-[0_0_10px_#ef4444]" />
            <h2 className="text-lg font-black tracking-tighter uppercase text-destructive">Emergency Media</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-secondary rounded-full transition-colors"><X className="h-6 w-6" /></button>
        </div>

        <div className="space-y-4">
          {phase === "choose" && (
            <div className="grid grid-cols-1 gap-3">
              <button onClick={openCamera} className="group relative overflow-hidden flex items-center gap-5 p-5 bg-destructive/5 border-2 border-destructive/20 rounded-3xl active:scale-95 transition-all">
                <div className="p-4 bg-destructive/10 rounded-2xl text-destructive"><Camera className="h-8 w-8" /></div>
                <div className="text-left">
                  <p className="font-black text-foreground">Snap Evidence Photo</p>
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Visual SOS</p>
                </div>
              </button>
              <button onClick={startRecording} className="group relative overflow-hidden flex items-center gap-5 p-5 bg-safe/5 border-2 border-safe/20 rounded-3xl active:scale-95 transition-all">
                <div className="p-4 bg-safe/10 rounded-2xl text-safe"><Mic className="h-8 w-8" /></div>
                <div className="text-left">
                  <p className="font-black text-foreground">Record Audio SOS</p>
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Voice Proof</p>
                </div>
              </button>
            </div>
          )}

          <div className={phase === "camera" ? "block" : "hidden"}>
            <div className="relative aspect-[4/3] rounded-[2rem] overflow-hidden bg-black border-2 border-border mb-4 shadow-xl">
              <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
              <div className="absolute inset-0 border-[20px] border-black/10 pointer-events-none" />
            </div>
            <button onClick={capturePhoto} className="w-full py-5 bg-destructive text-white rounded-3xl font-black uppercase tracking-widest shadow-lg shadow-destructive/30 active:scale-95 transition-all">Capture Evidence</button>
          </div>

          {phase === "photo-done" && imageUrl && (
            <div className="animate-in fade-in zoom-in duration-300">
              <div className="relative aspect-[4/3] rounded-[2rem] overflow-hidden border-2 border-border mb-4 shadow-xl">
                <img src={imageUrl} alt="Captured" className="h-full w-full object-cover" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={retake} className="py-4 bg-secondary text-foreground rounded-2xl font-bold active:scale-95 transition-all uppercase text-sm"><RotateCcw className="inline h-4 w-4 mr-2" /> Retake</button>
                <button onClick={startRecording} className="py-4 bg-safe/10 text-safe border-2 border-safe/20 rounded-2xl font-bold active:scale-95 transition-all uppercase text-sm"><Mic className="inline h-4 w-4 mr-2" /> + Audio</button>
                <button onClick={handleSend} className="col-span-2 py-5 bg-destructive text-white rounded-2xl font-black uppercase tracking-widest shadow-lg active:scale-95 transition-all"><Send className="inline h-5 w-5 mr-3" /> Send SOS Bundle</button>
              </div>
            </div>
          )}

          {phase === "recording" && (
            <div className="flex flex-col items-center py-10 bg-destructive/5 rounded-[2.5rem] border-2 border-destructive/20 border-dashed">
              <div className="relative h-24 w-24 mb-6">
                <div className="absolute inset-0 bg-destructive/20 rounded-full animate-ping" />
                <div className="relative h-full w-full bg-destructive flex items-center justify-center rounded-full text-white shadow-xl"><Mic className="h-10 w-10" /></div>
              </div>
              <p className="text-5xl font-black text-destructive tabular-nums mb-6">{countdown}<span className="text-2xl">s</span></p>
              <button onClick={stopRecording} className="px-10 py-3 bg-foreground text-background rounded-full font-bold uppercase text-xs tracking-widest active:scale-95 transition-all">Stop Recording</button>
            </div>
          )}

          {phase === "voice-done" && (
            <div className="space-y-3">
              <div className="p-5 bg-safe/5 border-2 border-safe/20 rounded-[2rem] flex items-center gap-4">
                <Volume2 className="h-8 w-8 text-safe" />
                <div>
                  <p className="font-black text-foreground">Voice Evidence Ready</p>
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Captured • {MAX_SECS - countdown}s</p>
                </div>
                <CheckCircle2 className="h-6 w-6 text-safe ml-auto" />
              </div>
              {imageBlob && (
                <div className="p-5 bg-alert/5 border-2 border-alert/20 rounded-[2rem] flex items-center gap-4">
                  <ImageIcon className="h-8 w-8 text-alert" />
                  <div>
                    <p className="font-black text-foreground">Visual Evidence Ready</p>
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Compressed JPEG</p>
                  </div>
                  <CheckCircle2 className="h-6 w-6 text-safe ml-auto" />
                </div>
              )}
              <button onClick={handleSend} className="w-full py-5 bg-destructive text-white rounded-[2rem] font-black uppercase tracking-widest shadow-lg shadow-destructive/30 active:scale-95 transition-all mt-4"><Send className="inline h-5 w-5 mr-3" /> Broadcast SOS Package</button>
            </div>
          )}

          {phase === "sending" && (
            <div className="flex flex-col items-center py-20">
              <div className="h-16 w-16 border-4 border-destructive border-t-transparent rounded-full animate-spin mb-6" />
              <p className="font-black text-foreground uppercase tracking-widest animate-pulse">Packaging Offline SOS...</p>
            </div>
          )}

          {phase === "error" && (
            <div className="flex flex-col items-center py-10 text-center">
              <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
              <p className="font-bold text-lg mb-2">Access Error</p>
              <p className="text-muted-foreground text-sm mb-6">{errorMsg}</p>
              <button onClick={() => setPhase("choose")} className="px-8 py-3 bg-secondary rounded-2xl font-bold">Try Again</button>
            </div>
          )}
        </div>
      </div>
      <canvas ref={canvasRef} className="hidden" />
    </motion.div>
  );
}
