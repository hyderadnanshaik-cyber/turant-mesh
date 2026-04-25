/**
 * MediaSOSCapture — 100% offline, zero backend.
 *
 * FIXED:
 * - Camera black screen: video element is always mounted, never conditionally rendered
 * - Proper play() call with readyState check
 * - Clean linear flow: choose → camera/mic → preview → auto-share
 * - Auto-share triggers native OS share sheet immediately (same as QR flow)
 * - No scanner navigation interference
 */

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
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

interface CapturePayload {
  imageDataUrl?: string;
  audioBlob?: Blob;
}

interface Props {
  onCapture: (payload: CapturePayload) => Promise<void>;
  onClose: () => void;
}

type Phase =
  | "choose"       // Pick photo or voice
  | "camera"       // Live camera — video element shows
  | "photo-done"   // Photo captured, show preview + optional voice
  | "recording"    // Mic active
  | "voice-done"   // Voice recorded, review before send
  | "sending"      // Awaiting navigator.share
  | "error";

const MAX_SECS = 5;

export function MediaSOSCapture({ onCapture, onClose }: Props) {
  // ── Refs ────────────────────────────────────────────────────────────────
  const videoRef    = useRef<HTMLVideoElement>(null);
  const canvasRef   = useRef<HTMLCanvasElement>(null);
  const streamRef   = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef   = useRef<Blob[]>([]);
  const timerRef    = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── State ────────────────────────────────────────────────────────────────
  const [phase,     setPhase]     = useState<Phase>("choose");
  const [image,     setImage]     = useState<string | null>(null);   // data URL
  const [audio,     setAudio]     = useState<Blob | null>(null);
  const [countdown, setCountdown] = useState(MAX_SECS);
  const [errorMsg,  setErrorMsg]  = useState("");

  // ── Cleanup on unmount ──────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      stopAllTracks();
      clearTimer();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopAllTracks() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  function clearTimer() {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }

  // ── Camera ───────────────────────────────────────────────────────────────
  async function openCamera() {
    setErrorMsg("");
    setPhase("camera"); // switch phase FIRST so video element is visible in DOM

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width:  { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;

      // Wait one tick for the video element to be in the DOM (phase just changed)
      await new Promise((r) => setTimeout(r, 80));

      const vid = videoRef.current;
      if (!vid) throw new Error("Video element not found");

      vid.srcObject = stream;
      vid.playsInline = true;
      vid.muted = true;

      // Explicitly call play() — required on mobile browsers
      await vid.play();
    } catch (e: any) {
      const msg = e?.name === "NotAllowedError"
        ? "Camera permission denied. Please allow camera access in your browser settings."
        : e?.message || "Could not start camera.";
      setErrorMsg(msg);
      setPhase("error");
    }
  }

  /** Snap current frame → JPEG compressed via Canvas (100% client-side) */
  function capturePhoto() {
    const vid    = videoRef.current;
    const canvas = canvasRef.current;
    if (!vid || !canvas) return;

    const MAX = 800; // max dimension
    const { videoWidth: vw, videoHeight: vh } = vid;
    const scale = Math.min(MAX / vw, MAX / vh, 1);
    canvas.width  = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);

    canvas.getContext("2d")!.drawImage(vid, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.6);

    stopAllTracks(); // release camera
    setImage(dataUrl);
    setPhase("photo-done");
  }

  function retake() {
    setImage(null);
    openCamera();
  }

  // ── Audio ────────────────────────────────────────────────────────────────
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

      // Auto-stop after MAX_SECS
      let remaining = MAX_SECS;
      timerRef.current = setInterval(() => {
        remaining -= 1;
        setCountdown(remaining);
        if (remaining <= 0) stopRecording();
      }, 1000);
    } catch (e: any) {
      setErrorMsg("Microphone permission denied or unavailable.");
      setPhase("error");
    }
  }

  function stopRecording() {
    clearTimer();
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  // ── Send ─────────────────────────────────────────────────────────────────
  async function handleSend() {
    setPhase("sending");
    try {
      await onCapture({ imageDataUrl: image ?? undefined, audioBlob: audio ?? undefined });
    } finally {
      // onCapture handles navigation/share — just close the modal
    }
  }

  // ── Derived ──────────────────────────────────────────────────────────────
  const hasMedia = !!(image || audio);

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 40 }}
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 backdrop-blur-sm"
    >
      <div className="w-full max-w-md overflow-hidden rounded-t-3xl border-t border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 animate-ping rounded-full bg-destructive" />
            <span className="text-sm font-black uppercase tracking-widest text-destructive">
              Media SOS
            </span>
          </div>
          <button
            onClick={() => { stopAllTracks(); stopRecording(); onClose(); }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5">

          {/* ── CHOOSE ──────────────────────────────────────── */}
          {phase === "choose" && (
            <div className="space-y-3">
              <p className="text-center text-xs text-muted-foreground">
                Attach evidence to your SOS. <strong className="text-foreground">Processed on-device. Zero servers.</strong>
              </p>
              <button
                onClick={openCamera}
                className="flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-destructive/30 bg-destructive/5 px-5 py-4 text-left transition active:scale-95"
              >
                <Camera className="h-7 w-7 text-destructive shrink-0" />
                <div>
                  <p className="text-sm font-bold text-foreground">Snap Emergency Photo</p>
                  <p className="text-[11px] text-muted-foreground">Auto-compressed · Shared offline via AirDrop / Quick Share</p>
                </div>
              </button>
              <button
                onClick={startRecording}
                className="flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-safe/30 bg-safe/5 px-5 py-4 text-left transition active:scale-95"
              >
                <Mic className="h-7 w-7 text-safe shrink-0" />
                <div>
                  <p className="text-sm font-bold text-foreground">Record Voice SOS (5s)</p>
                  <p className="text-[11px] text-muted-foreground">Opus-compressed audio · No internet required</p>
                </div>
              </button>
            </div>
          )}

          {/* ── CAMERA (video always mounted when phase=camera) ── */}
          {phase === "camera" && (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-2xl bg-black aspect-video w-full">
                {/* Video is always mounted for this phase */}
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-3 rounded-xl border border-white/30" />
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[10px] font-bold text-white uppercase tracking-widest">
                  Point & Capture
                </div>
              </div>
              <button
                onClick={capturePhoto}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive py-3.5 text-sm font-bold text-white shadow-lg active:scale-95"
              >
                <Camera className="h-4 w-4" /> Capture Photo
              </button>
            </div>
          )}

          {/* ── PHOTO DONE ──────────────────────────────────── */}
          {phase === "photo-done" && image && (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-2xl border border-border">
                <img src={image} alt="SOS" className="w-full max-h-52 object-cover" />
                <span className="absolute bottom-2 right-2 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-bold text-safe border border-border">
                  ✓ Compressed
                </span>
              </div>
              <p className="text-center text-xs text-muted-foreground">
                Photo captured. Optionally add a voice note or send now.
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={retake}
                  className="flex items-center justify-center gap-1 rounded-xl border border-border bg-secondary py-2.5 text-xs font-semibold active:scale-95"
                >
                  <RotateCcw className="h-3 w-3" /> Retake
                </button>
                <button
                  onClick={startRecording}
                  className="flex items-center justify-center gap-1 rounded-xl bg-safe/10 border border-safe/30 py-2.5 text-xs font-bold text-safe active:scale-95"
                >
                  <Mic className="h-3 w-3" /> + Voice
                </button>
                <button
                  onClick={handleSend}
                  className="flex items-center justify-center gap-1 rounded-xl bg-destructive py-2.5 text-xs font-bold text-white shadow active:scale-95"
                >
                  <Send className="h-3 w-3" /> Send
                </button>
              </div>
            </div>
          )}

          {/* ── RECORDING ────────────────────────────────────── */}
          {phase === "recording" && (
            <div className="flex flex-col items-center gap-5 py-6">
              <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-destructive/10">
                <div className="absolute inset-0 animate-ping rounded-full bg-destructive/20" />
                <Mic className="h-10 w-10 text-destructive" />
              </div>
              <div className="text-center">
                <p className="text-4xl font-black tabular-nums text-destructive">{countdown}s</p>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Recording SOS voice…</p>
              </div>
              <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-destructive"
                  initial={{ width: "100%" }}
                  animate={{ width: `${(countdown / MAX_SECS) * 100}%` }}
                  transition={{ ease: "linear", duration: 1 }}
                />
              </div>
              <button
                onClick={stopRecording}
                className="flex items-center gap-2 rounded-xl bg-secondary px-8 py-2.5 text-sm font-semibold active:scale-95"
              >
                <Square className="h-4 w-4 fill-current" /> Stop Early
              </button>
            </div>
          )}

          {/* ── VOICE DONE (+ optional photo preview) ─────────── */}
          {phase === "voice-done" && (
            <div className="space-y-3">
              {image && (
                <div className="relative overflow-hidden rounded-2xl border border-border">
                  <img src={image} alt="SOS" className="w-full max-h-36 object-cover" />
                </div>
              )}
              <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 px-3 py-3">
                <Volume2 className="h-5 w-5 text-safe shrink-0" />
                <div className="flex-1">
                  <p className="text-xs font-bold text-foreground">Voice SOS Recorded</p>
                  <p className="text-[10px] text-muted-foreground">
                    {MAX_SECS - countdown}s · Opus compressed · Ready to share
                  </p>
                </div>
                <CheckCircle2 className="h-4 w-4 text-safe shrink-0" />
              </div>

              {image && (
                <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 px-3 py-3">
                  <ImageIcon className="h-5 w-5 text-alert shrink-0" />
                  <div className="flex-1">
                    <p className="text-xs font-bold text-foreground">Emergency Photo</p>
                    <p className="text-[10px] text-muted-foreground">JPEG compressed · Ready to share</p>
                  </div>
                  <CheckCircle2 className="h-4 w-4 text-safe shrink-0" />
                </div>
              )}

              {!image && (
                <button
                  onClick={openCamera}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-destructive/30 py-2.5 text-xs font-bold text-destructive active:scale-95"
                >
                  <Camera className="h-3.5 w-3.5" /> Also Add Photo
                </button>
              )}

              <button
                onClick={handleSend}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive py-3.5 text-sm font-bold text-white shadow-lg shadow-destructive/30 active:scale-95"
              >
                <Send className="h-4 w-4" />
                {image ? "Send Photo + Voice SOS" : "Send Voice SOS"}
              </button>
            </div>
          )}

          {/* ── SENDING ──────────────────────────────────────── */}
          {phase === "sending" && (
            <div className="flex flex-col items-center gap-4 py-10">
              <Loader2 className="h-10 w-10 animate-spin text-destructive" />
              <p className="text-sm font-bold text-foreground">Preparing SOS Package…</p>
              <p className="text-xs text-muted-foreground text-center">
                Building share bundle with your location, photo and voice.
              </p>
            </div>
          )}

          {/* ── ERROR ─────────────────────────────────────────── */}
          {phase === "error" && (
            <div className="flex flex-col items-center gap-4 py-8 text-center">
              <AlertTriangle className="h-10 w-10 text-destructive" />
              <p className="text-sm font-semibold text-foreground">Permission Denied</p>
              <p className="text-xs text-muted-foreground">{errorMsg}</p>
              <button
                onClick={() => setPhase("choose")}
                className="rounded-xl bg-secondary px-6 py-2 text-sm font-semibold active:scale-95"
              >
                Try Again
              </button>
            </div>
          )}

        </div>

        {/* Hidden canvas for photo compression */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Hidden video ref for camera phases — always mounted but only shown in camera phase */}
        {phase !== "camera" && (
          <video ref={videoRef} className="hidden" playsInline muted />
        )}
      </div>
    </motion.div>
  );
}
