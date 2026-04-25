/**
 * MediaSOSCapture — Combined Evidence Mode
 *
 * This version uses a "Single File" strategy for maximum offline reliability.
 * Instead of sending multiple files (which mobile browsers often block),
 * it draws the QR beacon directly onto the corner of the captured photo.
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
      setErrorMsg(err.message || "Camera access failed.");
      setPhase("error");
    }
  };

  const capturePhoto = () => {
    const vid = videoRef.current;
    const canvas = canvasRef.current;
    if (!vid || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // High res for the final evidence
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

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
    
    // 1. Get Location
    const pos = await new Promise<GeolocationPosition | null>((res) => {
      navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 1500 });
    });

    const lat = pos?.coords.latitude;
    const lon = pos?.coords.longitude;
    const content = `🚨 SOS EMERGENCY: Please help at ${lat?.toFixed(5) ?? "unknown"}, ${lon?.toFixed(5) ?? ""}`;
    
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");

    if (canvas && ctx && imageBlob) {
      try {
        // Redraw base photo
        const baseImg = await new Promise<HTMLImageElement>((res, rej) => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = rej;
          img.src = imageUrl!;
        });
        
        ctx.drawImage(baseImg, 0, 0);

        // Generate and overlay QR
        const dummy: Message = {
          id: `sos-${Date.now()}`,
          type: "alert",
          content,
          timestamp: Date.now(),
          expiry: Date.now() + 24 * 3600_000,
          lat, lon
        };
        const qrDataUrl = await QRCode.toDataURL(encodeMessageForQR(dummy), { width: 400, margin: 2 });
        const qrImg = await new Promise<HTMLImageElement>((res) => {
          const img = new Image();
          img.onload = () => res(img);
          img.src = qrDataUrl;
        });

        // Position QR in bottom right with a white background for contrast
        const qrSize = Math.min(canvas.width, canvas.height) * 0.35; // 35% of smallest dimension
        const x = canvas.width - qrSize - 20;
        const y = canvas.height - qrSize - 20;

        ctx.fillStyle = "white";
        ctx.fillRect(x - 5, y - 5, qrSize + 10, qrSize + 10);
        ctx.drawImage(qrImg, x, y, qrSize, qrSize);

        // Add Timestamp watermark
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(20, canvas.height - 60, 300, 40);
        ctx.fillStyle = "white";
        ctx.font = "bold 24px monospace";
        ctx.fillText(new Date().toLocaleString(), 30, canvas.height - 32);

        // Export combined file
        canvas.toBlob(async (combinedBlob) => {
          if (combinedBlob) {
            const combinedFile = new File([combinedBlob], "turant-sos-evidence.jpg", { type: "image/jpeg" });
            
            if (navigator.share) {
              await navigator.share({
                title: "🚨 URGENT SOS",
                text: content,
                files: [combinedFile]
              }).catch(console.warn);
            }

            // Save to local store
            const reader = new FileReader();
            reader.onloadend = () => {
              onCapture({ imageDataUrl: reader.result as string, audioBlob: audioBlob || undefined }).catch(() => {});
              onClose();
            };
            reader.readAsDataURL(combinedBlob);
          }
        }, "image/jpeg", 0.8);

      } catch (err) {
        console.error("Combined image failed", err);
        onClose();
      }
    } else {
      // Fallback if no photo
      onCapture({ audioBlob: audioBlob || undefined }).catch(() => {});
      onClose();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[300] flex items-end justify-center bg-black/90 backdrop-blur-xl p-4"
    >
      <div className="w-full max-w-md bg-card rounded-[3rem] border border-white/10 shadow-2xl p-8 overflow-hidden">
        <div className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-3">
            <div className="h-4 w-4 bg-destructive rounded-full animate-pulse shadow-[0_0_15px_#ef4444]" />
            <h2 className="text-lg font-black uppercase tracking-tighter text-destructive">Emergency Capture</h2>
          </div>
          <button onClick={onClose} className="p-2 bg-secondary rounded-full hover:rotate-90 transition-transform"><X className="h-6 w-6" /></button>
        </div>

        <div className="space-y-4">
          {phase === "choose" && (
            <div className="space-y-4">
              <button onClick={openCamera} className="w-full flex items-center gap-6 p-6 bg-destructive/10 border-2 border-destructive/20 rounded-[2rem] active:scale-95 transition-all">
                <div className="p-4 bg-destructive rounded-2xl text-white shadow-xl"><Camera className="h-10 w-10" /></div>
                <div className="text-left">
                  <p className="text-xl font-black">Snap Photo</p>
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Visual Evidence Beacon</p>
                </div>
              </button>
              <button onClick={startRecording} className="w-full flex items-center gap-6 p-6 bg-safe/10 border-2 border-safe/20 rounded-[2rem] opacity-70 hover:opacity-100 transition-all">
                <div className="p-4 bg-safe rounded-2xl text-white"><Mic className="h-10 w-10" /></div>
                <div className="text-left">
                  <p className="text-xl font-black">Voice Memo</p>
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest">Audio Context</p>
                </div>
              </button>
            </div>
          )}

          <div className={phase === "camera" ? "block" : "hidden"}>
            <div className="relative aspect-square rounded-[2.5rem] overflow-hidden bg-black mb-6 shadow-marker ring-1 ring-white/20">
              <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
            </div>
            <button onClick={capturePhoto} className="w-full py-6 bg-destructive text-white rounded-[2rem] font-black uppercase tracking-[0.2em] shadow-xl active:scale-95 transition-all">Capture Scene</button>
          </div>

          {phase === "photo-done" && imageUrl && (
            <div className="space-y-6">
              <div className="aspect-square rounded-[2.5rem] overflow-hidden border border-white/10 shadow-2xl">
                <img src={imageUrl} alt="SOS" className="h-full w-full object-cover" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <button onClick={() => { setImageUrl(null); openCamera(); }} className="py-4 bg-secondary rounded-2xl font-bold uppercase text-xs tracking-widest active:scale-95 transition-all">Retake</button>
                <button onClick={handleSend} className="py-4 bg-destructive text-white rounded-2xl font-black uppercase text-xs tracking-widest shadow-lg active:scale-95 transition-all">Share SOS</button>
              </div>
            </div>
          )}

          {phase === "recording" && (
            <div className="flex flex-col items-center py-16 bg-destructive/5 rounded-[3rem] border border-destructive/20 border-dashed">
              <div className="h-24 w-24 bg-destructive rounded-full flex items-center justify-center text-white animate-pulse shadow-[0_0_30px_#ef4444] mb-6">
                <Mic className="h-12 w-12" />
              </div>
              <p className="text-6xl font-black text-destructive tracking-tighter">{countdown}s</p>
            </div>
          )}

          {phase === "voice-done" && (
            <div className="space-y-6 text-center">
              <div className="inline-flex p-6 bg-safe/10 rounded-full text-safe mb-4"><CheckCircle2 className="h-16 w-16" /></div>
              <p className="text-2xl font-black">Voice Memo Ready</p>
              <button onClick={handleSend} className="w-full py-6 bg-destructive text-white rounded-[2rem] font-black uppercase tracking-widest shadow-xl active:scale-95 transition-all">Broadcast SOS</button>
            </div>
          )}

          {phase === "sending" && (
            <div className="flex flex-col items-center py-16">
              <div className="h-20 w-20 border-4 border-destructive border-t-transparent rounded-full animate-spin mb-8" />
              <p className="font-black text-xl text-center uppercase tracking-tighter">Fusing Evidence & Beacon...</p>
            </div>
          )}

          {phase === "error" && (
            <div className="flex flex-col items-center py-12 text-center">
              <AlertTriangle className="h-16 w-16 text-destructive mb-6" />
              <p className="font-bold text-muted-foreground mb-8">{errorMsg}</p>
              <button onClick={() => setPhase("choose")} className="px-10 py-4 bg-secondary rounded-[1.5rem] font-black uppercase text-xs">Reset</button>
            </div>
          )}
        </div>
      </div>
      <canvas ref={canvasRef} className="hidden" />
    </motion.div>
  );
}
