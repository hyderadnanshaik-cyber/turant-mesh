/**
 * MediaSOSCapture — Fused Evidence Mode
 * Dark-themed mission-critical UI
 */
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Camera, Mic, X, Loader2, CheckCircle2, AlertTriangle, Radio } from "lucide-react";
import QRCode from "qrcode";
import { encodeMessageForQR } from "@/lib/qr";
import { Message } from "@/lib/types";
import { EmergencyRelayModal } from "./EmergencyRelayModal";

interface CapturePayload { imageDataUrl?: string; audioBlob?: Blob; content?: string; }
interface Props { onCapture: (p: CapturePayload) => Promise<void>; onClose: () => void; }
type Phase = "choose" | "camera" | "photo-done" | "recording" | "voice-done" | "writing-text" | "sending" | "error";
const MAX_SECS = 5;

export function MediaSOSCapture({ onCapture, onClose }: Props) {
  const videoRef    = useRef<HTMLVideoElement>(null);
  const canvasRef   = useRef<HTMLCanvasElement>(null);
  const streamRef   = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef   = useRef<Blob[]>([]);
  const timerRef    = useRef<ReturnType<typeof setInterval> | null>(null);

  const [phase,    setPhase]    = useState<Phase>("choose");
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [imageUrl,  setImageUrl]  = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [countdown, setCountdown] = useState(MAX_SECS);
  const [errorMsg,  setErrorMsg]  = useState("");
  const [customText, setCustomText] = useState("");
  const [createdMessage, setCreatedMessage] = useState<Message | null>(null);

  useEffect(() => () => { stopAll(); clearTimer(); if (imageUrl) try { URL.revokeObjectURL(imageUrl); } catch {} }, []);

  const stopAll = () => { streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null; };
  const clearTimer = () => { if (timerRef.current) clearInterval(timerRef.current); timerRef.current = null; };

  const openCamera = async () => {
    setErrorMsg(""); setPhase("camera");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
    } catch (e: any) { setErrorMsg(e.message || "Camera blocked."); setPhase("error"); }
  };

  const capturePhoto = () => {
    const vid = videoRef.current, canvas = canvasRef.current;
    if (!vid || !canvas) return;
    const ctx = canvas.getContext("2d")!;
    canvas.width = vid.videoWidth; canvas.height = vid.videoHeight;
    ctx.drawImage(vid, 0, 0);
    canvas.toBlob(blob => {
      if (!blob) return;
      setImageBlob(blob); setImageUrl(URL.createObjectURL(blob));
      stopAll(); setPhase("photo-done");
    }, "image/jpeg", 0.8);
  };

  const startRecording = async () => {
    setErrorMsg(""); chunksRef.current = []; setCountdown(MAX_SECS);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"].find(t => MediaRecorder.isTypeSupported(t)) || "";
      recorderRef.current = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recorderRef.current.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorderRef.current.onstop = () => { setAudioBlob(new Blob(chunksRef.current, { type: mime || "audio/webm" })); stopAll(); setPhase("voice-done"); };
      recorderRef.current.start(); setPhase("recording");
      let left = MAX_SECS;
      timerRef.current = setInterval(() => { left--; setCountdown(left); if (left <= 0) stopRecording(); }, 1000);
    } catch { setErrorMsg("Mic access denied."); setPhase("error"); }
  };

  const stopRecording = () => { clearTimer(); if (recorderRef.current?.state === "recording") recorderRef.current.stop(); };

  const handleSend = async () => {
    setPhase("sending");
    const pos = await new Promise<GeolocationPosition | null>(res =>
      navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 1500 })
    );
    const lat = pos?.coords.latitude, lon = pos?.coords.longitude;
    const content = customText.trim() || `🚨 SOS: ${lat?.toFixed(5) ?? "Unknown"}, ${lon?.toFixed(5) ?? ""}`;

    if (canvasRef.current && imageBlob) {
      try {
        const ctx = canvasRef.current.getContext("2d")!;
        const baseImg = await new Promise<HTMLImageElement>(res => { const i = new Image(); i.onload = () => res(i); i.src = imageUrl!; });
        ctx.drawImage(baseImg, 0, 0);
        const dummy: Message = { id: `sos-${Date.now()}`, type: "alert", content, timestamp: Date.now(), expiry: Date.now() + 24*3600_000, lat, lon };
        const qrUrl = await QRCode.toDataURL(encodeMessageForQR(dummy), { width: 400, margin: 2 });
        const qrImg = await new Promise<HTMLImageElement>(res => { const i = new Image(); i.onload = () => res(i); i.src = qrUrl; });
        const sz = Math.min(canvasRef.current.width, canvasRef.current.height) * 0.4;
        const qx = (canvasRef.current.width - sz) / 2;
        const qy = 40;
        ctx.fillStyle = "white"; ctx.fillRect(qx - 10, qy - 10, sz + 20, sz + 20);
        ctx.drawImage(qrImg, qx, qy, sz, sz);
        ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(0, canvasRef.current.height - 48, canvasRef.current.width, 48);
        ctx.fillStyle = "white"; ctx.font = "bold 22px monospace"; ctx.fillText(`TURANT SOS · ${new Date().toLocaleString()}`, 16, canvasRef.current.height - 18);
        
        canvasRef.current.toBlob(async combined => {
          if (!combined) return;
          
          const files: File[] = [new File([combined], "sos-evidence.jpg", { type: "image/jpeg" })];
          if (audioBlob) {
            files.push(new File([audioBlob], "sos-voice.webm", { type: audioBlob.type }));
          }

          if (navigator.share) {
            await navigator.share({ title: "🚨 SOS EVIDENCE", text: content, files }).catch(() => {});
          }

          const reader = new FileReader();
          reader.onloadend = () => { 
            const finalMsg: Message = { ...dummy, imageData: reader.result as string, audioData: audioBlob ? URL.createObjectURL(audioBlob) : undefined };
            onCapture({ imageDataUrl: reader.result as string, audioBlob: audioBlob || undefined, content }).catch(() => {});
            setCreatedMessage(finalMsg);
          };
          reader.readAsDataURL(combined);
        }, "image/jpeg", 0.85);
      } catch { onClose(); }
    } else {
      // Audio-only case: Generate a QR beacon card to accompany the audio
      let finalMsg: Message = { id: `sos-v-${Date.now()}`, type: "alert", content, timestamp: Date.now(), expiry: Date.now() + 24*3600_000, lat, lon, audioData: audioBlob ? URL.createObjectURL(audioBlob) : undefined };
      
      if (canvasRef.current && navigator.share) {
        try {
          const ctx = canvasRef.current.getContext("2d")!;
          // Create a stylized "Voice SOS" card
          canvasRef.current.width = 800;
          canvasRef.current.height = 800;
          
          // Dark background with gradient
          const grad = ctx.createLinearGradient(0, 0, 800, 800);
          grad.addColorStop(0, "#0f172a");
          grad.addColorStop(1, "#1e293b");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 800, 800);
          
          // Draw a stylized Mic icon background or waveform
          ctx.strokeStyle = "rgba(239, 68, 68, 0.1)";
          ctx.lineWidth = 40;
          for (let i = 0; i < 5; i++) {
            ctx.beginPath();
            ctx.arc(400, 400, 100 + i * 60, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Generate and draw QR
          const qrUrl = await QRCode.toDataURL(encodeMessageForQR(finalMsg), { width: 500, margin: 2, color: { dark: "#000000", light: "#ffffff" } });
          const qrImg = await new Promise<HTMLImageElement>(res => { const i = new Image(); i.onload = () => res(i); i.src = qrUrl; });
          
          const qsz = 450;
          const qpx = (800 - qsz) / 2;
          const qpy = (800 - qsz) / 2 - 50;
          
          // QR White border
          ctx.fillStyle = "white";
          ctx.fillRect(qpx - 20, qpy - 20, qsz + 40, qsz + 40);
          ctx.drawImage(qrImg, qpx, qpy, qsz, qsz);
          
          // Text info
          ctx.fillStyle = "white";
          ctx.font = "black 32px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("🚨 TURANT VOICE SOS BEACON", 400, 700);
          ctx.font = "bold 24px monospace";
          ctx.fillStyle = "rgba(255,255,255,0.5)";
          ctx.fillText(new Date().toLocaleString(), 400, 740);

          const combinedBlob = await new Promise<Blob | null>(res => canvasRef.current!.toBlob(res, "image/jpeg", 0.9));
          if (combinedBlob) {
            const files = [
              new File([combinedBlob], "sos-beacon.jpg", { type: "image/jpeg" })
            ];
            if (audioBlob) {
              files.push(new File([audioBlob], "sos-voice.webm", { type: audioBlob.type }));
            }
            await navigator.share({ title: "🎙 VOICE SOS + BEACON", text: content, files }).catch(() => {});
          }
        } catch (err) {
          console.error("Failed to generate voice beacon", err);
          // Fallback to just sharing audio
          const files = audioBlob ? [new File([audioBlob], "sos-voice.webm", { type: audioBlob.type })] : [];
          await navigator.share({ title: "🎙 VOICE SOS", text: content, files: files as File[] }).catch(() => {});
        }
      }
      
      await onCapture({ audioBlob: audioBlob || undefined, content }).catch(() => {});
      setCreatedMessage(finalMsg);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[300] flex items-end justify-center bg-black/95 p-4 pb-6"
      style={{ backdropFilter: "blur(24px)" }}
    >
      <motion.div
        initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 32 }}
        className="w-full max-w-md rounded-[2.5rem] border border-white/8 bg-[hsl(225,22%,9%)] p-6 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-destructive text-white glow-red">
              <Camera className="h-5 w-5" strokeWidth={2.5} />
              <span className="absolute inset-0 rounded-2xl bg-destructive/40 animate-ping" />
            </div>
            <div>
              <h2 className="font-display text-lg font-black tracking-tighter text-foreground">Evidence Capture</h2>
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Fused Mesh Beacon</p>
            </div>
          </div>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:bg-destructive/20 hover:text-destructive transition-all active:scale-90">
            <X className="h-5 w-5" />
          </button>
        </div>

        <AnimatePresence mode="wait">
          {/* ── Choose ── */}
          {phase === "choose" && (
            <motion.div key="choose" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-3">
              <button onClick={openCamera} className="group w-full flex items-center gap-4 rounded-2xl border border-border bg-secondary/50 p-4 text-left transition-all hover:border-destructive/40 hover:bg-destructive/5 active:scale-95">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive group-hover:bg-destructive group-hover:text-white transition-all">
                  <Camera className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-black text-foreground">Snap Scene</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Visual evidence + QR beacon</p>
                </div>
              </button>
              <button onClick={startRecording} className="group w-full flex items-center gap-4 rounded-2xl border border-border bg-secondary/50 p-4 text-left transition-all hover:border-safe/40 hover:bg-safe/5 active:scale-95">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-safe/10 text-safe group-hover:bg-safe group-hover:text-white transition-all">
                  <Mic className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-black text-foreground">Voice Proof</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">5-second audio packet</p>
                </div>
              </button>
            </motion.div>
          )}

          {/* ── Camera ── */}
          {phase === "camera" && (
            <motion.div key="camera" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="scan-line relative aspect-square overflow-hidden rounded-2xl bg-black mb-4">
                <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
                {/* Corner brackets */}
                {[["top-3 left-3 border-t-2 border-l-2", ""], ["top-3 right-3 border-t-2 border-r-2", ""], ["bottom-3 left-3 border-b-2 border-l-2", ""], ["bottom-3 right-3 border-b-2 border-r-2", ""]].map(([cls], i) => (
                  <div key={i} className={`absolute h-8 w-8 border-destructive/80 rounded-sm ${cls}`} />
                ))}
              </div>
              <button onClick={capturePhoto} className="w-full rounded-xl bg-destructive py-4 font-black uppercase tracking-widest text-white glow-red active:scale-95 transition-all">
                Capture
              </button>
            </motion.div>
          )}

          {/* ── Photo Done ── */}
          {phase === "photo-done" && imageUrl && (
            <motion.div key="photo-done" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="space-y-4">
              <div className="aspect-square overflow-hidden rounded-2xl border border-border">
                <img src={imageUrl} alt="SOS evidence" className="h-full w-full object-cover" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => { setImageUrl(null); setImageBlob(null); openCamera(); }} className="rounded-xl bg-secondary py-4 font-black uppercase tracking-widest text-foreground active:scale-95 transition-all">
                  Retake
                </button>
                <button onClick={() => setPhase("writing-text")} className="rounded-xl bg-destructive py-4 font-black uppercase tracking-widest text-white glow-red active:scale-95 transition-all">
                  Next Step
                </button>
              </div>
            </motion.div>
          )}

          {/* ── Recording ── */}
          {phase === "recording" && (
            <motion.div key="recording" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-16">
              <div className="relative mb-6">
                <div className="h-28 w-28 rounded-full bg-destructive/10 border-2 border-destructive/30 flex items-center justify-center">
                  <Mic className="h-12 w-12 text-destructive" />
                </div>
                <div className="absolute inset-0 rounded-full border-2 border-destructive animate-ping opacity-30" />
              </div>
              <p className="font-display text-7xl font-black text-destructive tracking-tighter tabular-nums">{countdown}</p>
              <p className="mt-2 text-xs font-black uppercase tracking-widest text-muted-foreground">seconds remaining</p>
              <button onClick={stopRecording} className="mt-8 rounded-xl bg-secondary px-8 py-3 text-xs font-black uppercase tracking-widest text-foreground active:scale-95">
                Stop Early
              </button>
            </motion.div>
          )}

          {/* ── Voice Done ── */}
          {phase === "voice-done" && (
            <motion.div key="voice-done" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center py-12 text-center">
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-safe/10 text-safe glow-green">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <h3 className="font-display text-2xl font-black text-foreground mb-1">Voice Captured</h3>
              <p className="text-sm text-muted-foreground mb-8">Audio packet ready to broadcast</p>
              <button onClick={() => setPhase("writing-text")} className="w-full rounded-xl bg-destructive py-4 font-black uppercase tracking-widest text-white glow-red active:scale-95 transition-all">
                Add Description
              </button>
            </motion.div>
          )}

          {/* ── Writing Text ── */}
          {phase === "writing-text" && (
            <motion.div key="writing-text" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
               <div>
                  <label className="mb-2 block text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    Emergency Details
                  </label>
                  <div className="relative">
                    <textarea
                      autoFocus
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value)}
                      placeholder="What is happening? (e.g. 'Stuck on roof', 'Medical emergency', 'Road blocked')"
                      className="w-full resize-none rounded-2xl border border-border bg-secondary/30 p-5 text-sm font-medium leading-relaxed text-foreground outline-none transition-all focus:border-destructive/40 focus:bg-secondary/60 focus:ring-4 focus:ring-destructive/5"
                      rows={4}
                      maxLength={180}
                    />
                    <div className="absolute bottom-4 right-4 text-[9px] font-bold text-muted-foreground/40 uppercase tracking-widest">
                      {customText.length}/180
                    </div>
                  </div>
               </div>

               <div className="rounded-2xl bg-destructive/10 border border-destructive/20 p-4 flex gap-3 items-start">
                  <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                  <p className="text-[11px] font-medium text-destructive/80 leading-relaxed">
                    This text will be baked into your digital evidence and shared across the mesh network.
                  </p>
               </div>

               <button
                 onClick={handleSend}
                 className="w-full flex items-center justify-center gap-3 rounded-xl bg-destructive py-5 text-xs font-black uppercase tracking-[0.2em] text-white glow-red shadow-xl active:scale-95 transition-all"
               >
                 <Radio className="h-4 w-4" strokeWidth={3} />
                 Fuse & Broadcast
               </button>
            </motion.div>
          )}

          {/* ── Sending ── */}
          {phase === "sending" && (
            <motion.div key="sending" className="flex flex-col items-center py-16 text-center">
              <div className="mb-6 relative">
                <div className="h-20 w-20 rounded-full border-2 border-destructive/20 flex items-center justify-center">
                  <Loader2 className="h-10 w-10 text-destructive animate-spin" />
                </div>
                <div className="absolute inset-0 rounded-full border-2 border-destructive/30 animate-ping opacity-40" />
              </div>
              <h3 className="font-display text-xl font-black text-foreground">Fusing Beacon…</h3>
              <p className="mt-1 text-xs text-muted-foreground font-medium">Embedding QR + compositing image</p>
            </motion.div>
          )}

          {/* ── Error ── */}
          {phase === "error" && (
            <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-12 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
                <AlertTriangle className="h-8 w-8" />
              </div>
              <p className="mb-8 text-sm font-medium text-muted-foreground px-4">{errorMsg}</p>
              <button onClick={() => setPhase("choose")} className="rounded-xl bg-secondary px-10 py-4 font-black uppercase tracking-widest text-foreground active:scale-95">
                Try Again
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <canvas ref={canvasRef} className="hidden" />

      {createdMessage && (
        <EmergencyRelayModal 
          message={createdMessage} 
          open={true} 
          onClose={onClose} 
        />
      )}
    </motion.div>
  );
}
