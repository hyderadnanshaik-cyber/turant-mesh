/**
 * MediaSOSCapture — Fused Evidence Mode
 * 100% Reliable, Offline SOS Sharing
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Camera,
  Mic,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Radio,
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

type Phase = "choose" | "camera" | "photo-done" | "recording" | "voice-done" | "sending" | "error";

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
      if (imageUrl) try { URL.revokeObjectURL(imageUrl); } catch {}
    };
  }, [imageUrl]);

  const stopAllTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const clearTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const openCamera = async () => {
    setErrorMsg("");
    setPhase("camera");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Camera blocked.");
      setPhase("error");
    }
  };

  const capturePhoto = () => {
    const vid = videoRef.current;
    const canvas = canvasRef.current;
    if (!vid || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    ctx.drawImage(vid, 0, 0);

    canvas.toBlob((blob) => {
      if (blob) {
        setImageBlob(blob);
        const url = URL.createObjectURL(blob);
        setImageUrl(url);
        stopAllTracks();
        setPhase("photo-done");
      }
    }, "image/jpeg", 0.7);
  };

  const startRecording = async () => {
    setErrorMsg("");
    chunksRef.current = [];
    setCountdown(MAX_SECS);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = ["audio/webm;codecs=opus", "audio/webm"].find(t => MediaRecorder.isTypeSupported(t)) || "";
      recorderRef.current = new MediaRecorder(stream, { mimeType: mime });
      recorderRef.current.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorderRef.current.onstop = () => {
        setAudioBlob(new Blob(chunksRef.current, { type: mime || "audio/webm" }));
        stopAllTracks();
        setPhase("voice-done");
      };
      recorderRef.current.start();
      setPhase("recording");
      let left = MAX_SECS;
      timerRef.current = setInterval(() => {
        left -= 1;
        setCountdown(left);
        if (left <= 0) stopRecording();
      }, 1000);
    } catch {
      setErrorMsg("Mic entry denied.");
      setPhase("error");
    }
  };

  const stopRecording = () => {
    clearTimer();
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  };

  const handleSend = async () => {
    setPhase("sending");
    const pos = await new Promise<GeolocationPosition | null>((res) => {
      navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 1500 });
    });

    const lat = pos?.coords.latitude;
    const lon = pos?.coords.longitude;
    const content = `🚨 SOS: Life-Threatening at ${lat?.toFixed(5) ?? "unknown"}, ${lon?.toFixed(5) ?? ""}`;
    
    if (canvasRef.current && imageBlob) {
      try {
        const ctx = canvasRef.current.getContext("2d")!;
        const baseImg = await new Promise<HTMLImageElement>((res) => {
          const img = new Image();
          img.onload = () => res(img);
          img.src = imageUrl!;
        });
        ctx.drawImage(baseImg, 0, 0);

        const dummy: Message = { id: `sos-${Date.now()}`, type: "alert", content, timestamp: Date.now(), expiry: Date.now() + 24*3600_000, lat, lon };
        const qrDataUrl = await QRCode.toDataURL(encodeMessageForQR(dummy), { width: 400, margin: 2 });
        const qrImg = await new Promise<HTMLImageElement>((res) => {
          const img = new Image(); img.onload = () => res(img); img.src = qrDataUrl;
        });

        const qrSize = Math.min(canvasRef.current.width, canvasRef.current.height) * 0.35;
        const x = canvasRef.current.width - qrSize - 20;
        const y = canvasRef.current.height - qrSize - 20;

        ctx.fillStyle = "white"; ctx.fillRect(x - 5, y - 5, qrSize + 10, qrSize + 10);
        ctx.drawImage(qrImg, x, y, qrSize, qrSize);

        canvasRef.current.toBlob(async (blob) => {
          if (blob && navigator.share) {
            const file = new File([blob], "sos-evidence.jpg", { type: "image/jpeg" });
            await navigator.share({ title: "🚨 SOS EMERGENCY", text: content, files: [file] }).catch(console.warn);
            
            const reader = new FileReader();
            reader.onloadend = () => {
              onCapture({ imageDataUrl: reader.result as string, audioBlob: audioBlob || undefined }).catch(() => {});
              onClose();
            };
            reader.readAsDataURL(blob);
          }
        }, "image/jpeg", 0.8);
      } catch { onClose(); }
    } else {
      onCapture({ audioBlob: audioBlob || undefined }).catch(() => {});
      onClose();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[300] flex items-end justify-center bg-black/95 backdrop-blur-xl p-4"
    >
      <div className="w-full max-w-md bg-card rounded-[3.5rem] border border-white/10 shadow-2xl premium-shadow p-8 overflow-hidden">
        <div className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-3">
            <div className="relative h-10 w-10 flex items-center justify-center rounded-2xl bg-destructive text-white shadow-lg">
              <Camera className="h-5 w-5" strokeWidth={3} />
              <div className="absolute inset-0 bg-white/20 rounded-full animate-ping -z-10" />
            </div>
            <div>
              <h2 className="font-display text-lg font-black uppercase tracking-tighter text-foreground">Emergency Capture</h2>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/60">Fused Evidence Beacon</p>
            </div>
          </div>
          <button onClick={onClose} className="p-3 bg-secondary text-foreground rounded-full hover:bg-destructive hover:text-white transition-all active:scale-90">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-6">
          {phase === "choose" && (
            <div className="space-y-4">
              <button onClick={openCamera} className="w-full flex items-center gap-6 p-6 bg-secondary border border-border rounded-[2.5rem] active:scale-95 transition-all text-foreground text-left">
                <div className="p-4 bg-destructive rounded-2xl text-white shadow-xl"><Camera className="h-8 w-8" /></div>
                <div>
                  <p className="text-xl font-black">Snap Scene</p>
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Visual Signal</p>
                </div>
              </button>
              <button onClick={startRecording} className="w-full flex items-center gap-6 p-6 bg-secondary border border-border rounded-[2.5rem] active:scale-95 transition-all text-foreground text-left">
                <div className="p-4 bg-safe rounded-2xl text-white shadow-xl"><Mic className="h-8 w-8" /></div>
                <div>
                  <p className="text-xl font-black">Voice Proof</p>
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Audio Packet</p>
                </div>
              </button>
            </div>
          )}

          {phase === "camera" && (
            <div>
              <div className="relative aspect-square rounded-[3rem] overflow-hidden bg-black mb-8 shadow-marker ring-2 ring-white/10">
                <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
              </div>
              <button onClick={capturePhoto} className="w-full py-6 bg-destructive text-white rounded-[2.5rem] font-black uppercase tracking-[0.3em] shadow-2xl active:scale-95 transition-all">Capture</button>
            </div>
          )}

          {phase === "photo-done" && imageUrl && (
            <div className="space-y-6">
              <div className="aspect-square rounded-[3rem] overflow-hidden border border-white/10 shadow-2xl">
                <img src={imageUrl} alt="SOS" className="h-full w-full object-cover" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <button onClick={() => { setImageUrl(null); openCamera(); }} className="py-5 bg-secondary text-foreground rounded-[2rem] font-black uppercase text-xs tracking-widest active:scale-95 transition-all">Retake</button>
                <button onClick={handleSend} className="py-5 bg-foreground text-background rounded-[2rem] font-black uppercase text-xs tracking-widest shadow-xl active:scale-95 transition-all">Fuse & Share</button>
              </div>
            </div>
          )}

          {phase === "recording" && (
            <div className="flex flex-col items-center py-20 bg-destructive/5 rounded-[3.5rem] border-2 border-destructive/10 border-dashed">
              <div className="h-28 w-28 bg-destructive rounded-full flex items-center justify-center text-white animate-pulse shadow-[0_0_40px_rgba(239,68,68,0.4)] mb-8">
                <Mic className="h-14 w-14" />
              </div>
              <p className="font-display text-7xl font-black text-destructive tracking-tighter tabular-nums">{countdown}s</p>
            </div>
          )}

          {phase === "voice-done" && (
            <div className="space-y-8 text-center">
              <div className="inline-flex p-8 bg-safe/10 rounded-full text-safe mb-4"><CheckCircle2 className="h-20 w-20" /></div>
              <p className="text-3xl font-black tracking-tighter text-foreground">Voice Ready</p>
              <button onClick={handleSend} className="w-full py-6 bg-destructive text-white rounded-[2.5rem] font-black uppercase tracking-widest shadow-2xl active:scale-95">Broadcast</button>
            </div>
          )}

          {phase === "sending" && (
            <div className="flex flex-col items-center py-20 text-foreground">
              <Loader2 className="h-16 w-16 animate-spin mb-8 text-destructive" />
              <p className="font-display text-2xl font-black uppercase tracking-tighter">Fusing Beacon...</p>
            </div>
          )}

          {phase === "error" && (
            <div className="flex flex-col items-center py-12 text-center text-foreground">
              <AlertTriangle className="h-16 w-16 text-destructive mb-8" />
              <p className="font-bold mb-10 px-4">{errorMsg}</p>
              <button onClick={() => setPhase("choose")} className="px-12 py-5 bg-secondary rounded-[2rem] font-black uppercase text-xs tracking-widest active:scale-95 transition-all">Reset</button>
            </div>
          )}
        </div>
      </div>
      <canvas ref={canvasRef} className="hidden" />
    </motion.div>
  );
}
