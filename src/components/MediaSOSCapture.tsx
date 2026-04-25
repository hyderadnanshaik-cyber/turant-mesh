/**
 * MediaSOSCapture — 100% offline, zero backend.
 * Captures one compressed photo (via <canvas>) and one 5-sec voice memo
 * (via MediaRecorder), then bundles them into a native OS share payload
 * (AirDrop / Quick Share) plus a text-only QR fallback.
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
} from "lucide-react";

interface Props {
  /** Called with the compressed image data URL and audio blob (both optional) */
  onCapture: (payload: { imageDataUrl?: string; audioBlob?: Blob; audioDuration?: number }) => void;
  onClose: () => void;
}

type Phase = "idle" | "camera" | "captured-photo" | "recording" | "done" | "error";

const MAX_AUDIO_SECONDS = 5;
const CANVAS_SIZE = 640; // px — this is the max dimension for the compressed image

export function MediaSOSCapture({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioDuration, setAudioDuration] = useState(0);
  const [countdown, setCountdown] = useState(MAX_AUDIO_SECONDS);
  const [errorMsg, setErrorMsg] = useState("");

  // ── Stop all streams on unmount ──────────────────────────────────────────
  useEffect(() => {
    return () => {
      stopStream();
      clearCountdown();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopStream() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  function clearCountdown() {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }

  // ── Camera ───────────────────────────────────────────────────────────────
  async function openCamera() {
    setErrorMsg("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setPhase("camera");
    } catch {
      setErrorMsg("Camera permission denied or not available.");
      setPhase("error");
    }
  }

  /** Snap a frame and compress it via Canvas (100% client-side) */
  function capturePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    // Determine scaled dimensions keeping aspect ratio
    const { videoWidth, videoHeight } = video;
    const scale = Math.min(CANVAS_SIZE / videoWidth, CANVAS_SIZE / videoHeight, 1);
    canvas.width = Math.round(videoWidth * scale);
    canvas.height = Math.round(videoHeight * scale);

    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Compress to JPEG quality 0.55 — keeps file <50 KB for most scenes
    const dataUrl = canvas.toDataURL("image/jpeg", 0.55);
    setImageDataUrl(dataUrl);
    stopStream();
    setPhase("captured-photo");
  }

  function retakePhoto() {
    setImageDataUrl(null);
    setAudioBlob(null);
    openCamera();
  }

  // ── Audio ────────────────────────────────────────────────────────────────
  async function startRecording() {
    setErrorMsg("");
    chunksRef.current = [];
    setCountdown(MAX_AUDIO_SECONDS);

    // Prefer opus for best compression; fall back to whatever the browser supports
    const mimeType = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm"]
      .find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream, { mimeType: mimeType || undefined });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType || "audio/webm" });
        setAudioBlob(blob);
        stopStream();
        const elapsed = MAX_AUDIO_SECONDS - countdown;
        setAudioDuration(Math.max(elapsed, 1));
        setPhase("done");
        clearCountdown();
      };

      recorder.start();
      setPhase("recording");

      // Auto-stop after MAX_AUDIO_SECONDS
      let remaining = MAX_AUDIO_SECONDS;
      timerRef.current = setInterval(() => {
        remaining -= 1;
        setCountdown(remaining);
        if (remaining <= 0) stopRecording();
      }, 1000);
    } catch {
      setErrorMsg("Microphone permission denied or not available.");
      setPhase("error");
    }
  }

  function stopRecording() {
    clearCountdown();
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
  }

  // ── Submit ───────────────────────────────────────────────────────────────
  function handleSend() {
    onCapture({
      imageDataUrl: imageDataUrl ?? undefined,
      audioBlob: audioBlob ?? undefined,
      audioDuration: audioBlob ? audioDuration : undefined,
    });
  }

  // ── UI ───────────────────────────────────────────────────────────────────
  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 30, scale: 0.97 }}
      className="fixed inset-0 z-[200] flex items-end justify-center bg-background/80 backdrop-blur-sm p-4 pb-6"
    >
      <div className="w-full max-w-md rounded-3xl border border-border bg-card shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 animate-ping rounded-full bg-destructive" />
            <span className="text-sm font-bold uppercase tracking-widest text-destructive">
              Media SOS
            </span>
          </div>
          <button
            onClick={() => { stopStream(); stopRecording(); onClose(); }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-muted-foreground transition hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <AnimatePresence mode="wait">

            {/* ── IDLE: choose action ───────────────────────── */}
            {phase === "idle" && (
              <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                <p className="text-xs text-muted-foreground text-center">
                  Capture evidence to include with your SOS distress signal.
                  <br /><strong className="text-foreground">Zero internet. Zero servers.</strong>
                </p>
                <button
                  onClick={openCamera}
                  className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-secondary/30 px-5 py-4 transition hover:border-alert hover:bg-alert/5 active:scale-95"
                >
                  <Camera className="h-6 w-6 text-alert shrink-0" />
                  <div className="text-left">
                    <p className="text-sm font-bold text-foreground">Snap Emergency Photo</p>
                    <p className="text-[11px] text-muted-foreground">Auto-compressed for fast offline transfer</p>
                  </div>
                </button>
                <button
                  onClick={startRecording}
                  className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-secondary/30 px-5 py-4 transition hover:border-safe hover:bg-safe/5 active:scale-95"
                >
                  <Mic className="h-6 w-6 text-safe shrink-0" />
                  <div className="text-left">
                    <p className="text-sm font-bold text-foreground">Record Voice SOS (5s)</p>
                    <p className="text-[11px] text-muted-foreground">Compressed audio — no cloud required</p>
                  </div>
                </button>
              </motion.div>
            )}

            {/* ── CAMERA LIVE VIEW ─────────────────────────── */}
            {phase === "camera" && (
              <motion.div key="camera" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                <div className="relative overflow-hidden rounded-2xl bg-foreground aspect-video">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-white/30" />
                </div>
                <button
                  onClick={capturePhoto}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-alert py-3 text-sm font-bold text-white shadow-lg active:scale-95"
                >
                  <Camera className="h-4 w-4" />
                  Capture Photo
                </button>
              </motion.div>
            )}

            {/* ── PHOTO PREVIEW + option to record audio ────── */}
            {phase === "captured-photo" && imageDataUrl && (
              <motion.div key="preview" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                <div className="relative overflow-hidden rounded-2xl border border-border">
                  <img src={imageDataUrl} alt="SOS capture" className="w-full object-cover max-h-52" />
                  <div className="absolute bottom-2 right-2 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-bold text-safe border border-border">
                    ✓ Compressed
                  </div>
                </div>
                <p className="text-center text-xs text-muted-foreground">
                  Photo captured. Optionally add a voice note ({MAX_AUDIO_SECONDS}s).
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={retakePhoto}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary py-2.5 text-xs font-semibold text-muted-foreground active:scale-95"
                  >
                    <Camera className="h-3.5 w-3.5" /> Retake
                  </button>
                  <button
                    onClick={startRecording}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-safe py-2.5 text-xs font-bold text-white active:scale-95"
                  >
                    <Mic className="h-3.5 w-3.5" /> Add Voice
                  </button>
                </div>
                <button
                  onClick={handleSend}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive py-3 text-sm font-bold text-white shadow-lg active:scale-95"
                >
                  <Send className="h-4 w-4" />
                  Send Photo SOS
                </button>
              </motion.div>
            )}

            {/* ── RECORDING ────────────────────────────────── */}
            {phase === "recording" && (
              <motion.div key="recording" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-5 py-4">
                <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-destructive/10">
                  <div className="absolute inset-0 animate-ping rounded-full bg-destructive/20" />
                  <Mic className="h-10 w-10 text-destructive" />
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold tabular-nums text-destructive">{countdown}s</p>
                  <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold">Recording…</p>
                </div>
                <div className="h-1.5 w-full rounded-full bg-secondary">
                  <motion.div
                    className="h-full rounded-full bg-destructive"
                    initial={{ width: "100%" }}
                    animate={{ width: `${(countdown / MAX_AUDIO_SECONDS) * 100}%` }}
                    transition={{ ease: "linear" }}
                  />
                </div>
                <button
                  onClick={stopRecording}
                  className="flex items-center gap-2 rounded-xl bg-secondary px-6 py-2.5 text-sm font-semibold active:scale-95"
                >
                  <Square className="h-4 w-4 fill-current" /> Stop Early
                </button>
              </motion.div>
            )}

            {/* ── DONE: image + audio ready ─────────────────── */}
            {phase === "done" && (
              <motion.div key="done" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                <div className="flex flex-col gap-2">
                  {imageDataUrl && (
                    <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 px-3 py-2.5">
                      <ImageIcon className="h-5 w-5 text-alert shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-foreground">Photo Captured</p>
                        <p className="text-[10px] text-muted-foreground">Compressed JPEG · Ready for transfer</p>
                      </div>
                      <CheckCircle2 className="h-4 w-4 text-safe shrink-0" />
                    </div>
                  )}
                  {audioBlob && (
                    <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 px-3 py-2.5">
                      <Volume2 className="h-5 w-5 text-safe shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-foreground">Voice Memo Recorded</p>
                        <p className="text-[10px] text-muted-foreground">{audioDuration}s · Compressed Opus audio</p>
                      </div>
                      <CheckCircle2 className="h-4 w-4 text-safe shrink-0" />
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-border/50 bg-secondary/20 px-3 py-2 text-[11px] text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">How it's transferred: </strong>
                  Media is bundled and sent via native OS sharing (AirDrop / Quick Share). A text-only QR fallback is also generated automatically.
                </div>

                <button
                  onClick={handleSend}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive py-3.5 text-sm font-bold text-white shadow-lg shadow-destructive/30 active:scale-95"
                >
                  <Send className="h-4 w-4" />
                  Send Full SOS Package
                </button>
              </motion.div>
            )}

            {/* ── ERROR ─────────────────────────────────────── */}
            {phase === "error" && (
              <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-3 py-6 text-center">
                <AlertTriangle className="h-10 w-10 text-destructive" />
                <p className="text-sm font-semibold text-foreground">Permission Denied</p>
                <p className="text-xs text-muted-foreground">{errorMsg}</p>
                <button onClick={() => setPhase("idle")} className="rounded-xl bg-secondary px-5 py-2 text-sm font-semibold">
                  Try Again
                </button>
              </motion.div>
            )}

          </AnimatePresence>

          {/* Hidden canvas for photo compression */}
          <canvas ref={canvasRef} className="hidden" />
        </div>
      </div>
    </motion.div>
  );
}
