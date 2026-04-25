/**
 * MediaSOSCapture — 100% offline, zero backend.
 * 
 * HARDENED:
 * - Removed suspected crash sources (async fetch on dataUrls)
 * - Improved state protection and cleanup
 * - Robust error handling for camera/mic permissions
 * - Simplified sharing logic to prevent OS-level blockers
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

  // Helper to convert dataUrl to Blob without fetch()
  const dataUrlToBlob = (dataUrl: string) => {
    const parts = dataUrl.split(",");
    const byteString = atob(parts[1]);
    const mimeString = parts[0].split(":")[1].split(";")[0];
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
    return new Blob([ab], { type: mimeString });
  };

  useEffect(() => {
    return () => {
      stopAllTracks();
      clearTimer();
      if (imageUrl) {
        try { URL.revokeObjectURL(imageUrl); } catch (e) {}
      }
    };
  }, [imageUrl]);

  const stopAllTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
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
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera API not supported on this browser.");
      }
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
      setErrorMsg(err.message || "Failed to access camera.");
      setPhase("error");
    }
  };

  const capturePhoto = () => {
    const vid = videoRef.current;
    const canvas = canvasRef.current;
    if (!vid || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const MAX_SIZE = 600;
    const scale = Math.min(MAX_SIZE / vid.videoWidth, MAX_SIZE / vid.videoHeight, 1);
    canvas.width = vid.videoWidth * scale;
    canvas.height = vid.videoHeight * scale;
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      if (blob) {
        setImageBlob(blob);
        const url = URL.createObjectURL(blob);
        setImageUrl(url);
        stopAllTracks();
        setPhase("photo-done");
      }
    }, "image/jpeg", 0.6);
  };

  const startRecording = async () => {
    setErrorMsg("");
    chunksRef.current = [];
    setCountdown(MAX_SECS);
    
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Audio API not supported.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/mpeg", "audio/webm"]
        .find(type => MediaRecorder.isTypeSupported(type)) || "";

      recorderRef.current = new MediaRecorder(stream, { mimeType: mime });
      recorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorderRef.current.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime || "audio/webm" });
        setAudioBlob(blob);
        stopAllTracks();
        setPhase("voice-done");
      };

      recorderRef.current.start();
      setPhase("recording");
      
      let timeLeft = MAX_SECS;
      timerRef.current = setInterval(() => {
        timeLeft -= 1;
        setCountdown(timeLeft);
        if (timeLeft <= 0) stopRecording();
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err.message || "Mic access failed.");
      setPhase("error");
    }
  };

  const stopRecording = () => {
    clearTimer();
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
  };

  const handleSend = async () => {
    setPhase("sending");
    
    // Quick location fetch (1s)
    const pos = await new Promise<GeolocationPosition | null>((res) => {
      navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 1200 });
    });

    const files: File[] = [];
    const lat = pos?.coords.latitude;
    const lon = pos?.coords.longitude;
    const content = `🚨 SOS EMERGENCY: ${lat ? `${lat.toFixed(5)}, ${lon?.toFixed(5)}` : "Unknown Location"}`;

    if (imageBlob) files.push(new File([imageBlob], "sos-evidence.jpg", { type: "image/jpeg" }));
    if (audioBlob) files.push(new File([audioBlob], "sos-voice.m4a", { type: audioBlob.type }));

    try {
      const dummyMsg: Message = {
        id: `sos-${Date.now()}`,
        type: "alert",
        content,
        timestamp: Date.now(),
        expiry: Date.now() + 24 * 3600_000,
        lat, lon
      };
      const qrDataUrl = await QRCode.toDataURL(encodeMessageForQR(dummyMsg), { width: 500 });
      files.push(new File([dataUrlToBlob(qrDataUrl)], "sos-qr.png", { type: "image/png" }));
    } catch {}

    if (navigator.share && files.length > 0) {
      try {
        await navigator.share({ title: "🚨 SOS DISTRESS", text: content, files });
      } catch (e) {
        console.warn("Share failed:", e);
      }
    }

    // Sync back to store in background
    if (imageBlob) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onCapture({ imageDataUrl: reader.result as string, audioBlob: audioBlob || undefined }).catch(() => {});
        onClose();
      };
      reader.readAsDataURL(imageBlob);
    } else {
      onCapture({ audioBlob: audioBlob || undefined }).catch(() => {});
      onClose();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[300] flex items-end justify-center bg-black/80 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-md bg-card rounded-[2.5rem] border border-border shadow-2xl p-6 overflow-hidden">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 bg-destructive rounded-full animate-pulse" />
            <h2 className="text-sm font-black uppercase tracking-widest text-destructive">Emergency Media</h2>
          </div>
          <button onClick={onClose} className="p-2 bg-secondary rounded-full"><X className="h-4 w-4" /></button>
        </div>

        <div className="space-y-4">
          {phase === "choose" && (
            <div className="grid grid-cols-1 gap-3">
              <button onClick={openCamera} className="flex items-center gap-4 p-5 bg-destructive/5 border border-destructive/20 rounded-3xl active:scale-95 transition-all">
                <div className="p-3 bg-destructive/10 rounded-2xl text-destructive"><Camera className="h-6 w-6" /></div>
                <div className="text-left">
                  <p className="font-bold">Snap SOS Photo</p>
                  <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Visual Evidence</p>
                </div>
              </button>
              <button onClick={startRecording} className="flex items-center gap-4 p-5 bg-safe/5 border border-safe/20 rounded-3xl active:scale-95 transition-all">
                <div className="p-3 bg-safe/10 rounded-2xl text-safe"><Mic className="h-6 w-6" /></div>
                <div className="text-left">
                  <p className="font-bold">Record SOS Voice</p>
                  <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">Audio Proof</p>
                </div>
              </button>
            </div>
          )}

          <div className={phase === "camera" ? "block" : "hidden"}>
            <div className="relative aspect-square rounded-[2rem] overflow-hidden bg-black mb-4">
              <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
            </div>
            <button onClick={capturePhoto} className="w-full py-4 bg-destructive text-white rounded-2xl font-black uppercase tracking-widest active:scale-95">Capture</button>
          </div>

          {phase === "photo-done" && imageUrl && (
            <div className="space-y-4">
              <div className="aspect-square rounded-[2rem] overflow-hidden border border-border shadow-lg">
                <img src={imageUrl} alt="SOS" className="h-full w-full object-cover" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => { setImageUrl(null); openCamera(); }} className="py-3 bg-secondary rounded-2xl font-bold uppercase text-xs">Retake</button>
                <button onClick={startRecording} className="py-3 bg-safe/10 text-safe border border-safe/20 rounded-2xl font-bold uppercase text-xs">Add Audio</button>
                <button onClick={handleSend} className="col-span-2 py-4 bg-destructive text-white rounded-2xl font-black uppercase active:scale-95">Send Full Package</button>
              </div>
            </div>
          )}

          {phase === "recording" && (
            <div className="flex flex-col items-center py-10">
              <div className="h-20 w-20 bg-destructive rounded-full flex items-center justify-center text-white animate-pulse mb-4">
                <Mic className="h-10 w-10" />
              </div>
              <p className="text-4xl font-black text-destructive">{countdown}s</p>
              <button onClick={stopRecording} className="mt-6 px-8 py-2 bg-secondary rounded-full font-bold text-xs uppercase">Stop</button>
            </div>
          )}

          {phase === "voice-done" && (
            <div className="space-y-4">
              <div className="p-4 bg-safe/5 border border-safe/20 rounded-2xl flex items-center gap-3">
                <Volume2 className="h-6 w-6 text-safe" />
                <p className="text-sm font-bold">Voice Evidence Captured</p>
                <CheckCircle2 className="h-5 w-5 text-safe ml-auto" />
              </div>
              <button onClick={handleSend} className="w-full py-4 bg-destructive text-white rounded-2xl font-black uppercase active:scale-95">Send SOS Now</button>
            </div>
          )}

          {phase === "sending" && (
            <div className="flex flex-col items-center py-12">
              <Loader2 className="h-10 w-10 animate-spin text-destructive mb-4" />
              <p className="text-xs font-bold uppercase tracking-widest">Opening Secure Share...</p>
            </div>
          )}

          {phase === "error" && (
            <div className="flex flex-col items-center py-8 text-center">
              <AlertTriangle className="h-10 w-10 text-destructive mb-4" />
              <p className="text-xs text-muted-foreground mb-6">{errorMsg}</p>
              <button onClick={() => setPhase("choose")} className="px-6 py-2 bg-secondary rounded-xl font-bold text-sm">Try Again</button>
            </div>
          )}
        </div>
      </div>
      <canvas ref={canvasRef} className="hidden" />
    </motion.div>
  );
}
