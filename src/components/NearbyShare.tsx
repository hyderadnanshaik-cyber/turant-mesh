import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radio,
  CheckCircle,
  XCircle,
  Loader2,
  Copy,
  Share2,
  Smartphone,
} from "lucide-react";
import QRCode from "qrcode";
import { encodeMessageForQR } from "@/lib/qr";
import type { Message } from "@/lib/db";

type Step = "idle" | "sharing" | "success" | "fallback" | "error";

interface Props {
  msg: Message;
  onClose: () => void;
}

export function NearbyShare({ msg, onClose }: Props) {
  const [step, setStep] = useState<Step>("idle");
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // The ONE-TAP share function
  const shareNow = async () => {
    setStep("sharing");

    try {
      // Generate QR image blob
      const payload = encodeMessageForQR(msg);
      const qrDataUrl = await QRCode.toDataURL(payload, {
        width: 600,
        margin: 1,
        errorCorrectionLevel: "M",
      });
      const res = await fetch(qrDataUrl);
      const blob = await res.blob();
      const file = new File([blob], "turant-alert.png", { type: "image/png" });

      const shareText = `🚨 [TURANT ${msg.type.toUpperCase()}] ${msg.content}`;

      // Try sharing with file attachment first
      if (navigator.share) {
        const shareDataWithFile = {
          title: `TURANT ${msg.type.toUpperCase()} Alert`,
          text: shareText,
          files: [file],
        };

        try {
          if (navigator.canShare && navigator.canShare(shareDataWithFile)) {
            await navigator.share(shareDataWithFile);
            setStep("success");
            return;
          }
        } catch {
          // File sharing not supported, try text only
        }

        // Fallback: share text only
        try {
          await navigator.share({
            title: `TURANT ${msg.type.toUpperCase()} Alert`,
            text: shareText,
          });
          setStep("success");
          return;
        } catch (err) {
          // User cancelled or share failed
          if ((err as DOMException)?.name === "AbortError") {
            setStep("idle");
            return;
          }
        }
      }

      // If navigator.share is not available, show fallback
      setStep("fallback");
    } catch {
      setErrorMsg("Failed to prepare share data.");
      setStep("error");
    }
  };

  const copyToClipboard = async () => {
    const shareText = `🚨 [TURANT ${msg.type.toUpperCase()}] ${msg.content}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const ta = document.createElement("textarea");
      ta.value = shareText;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-sm"
      style={{ pointerEvents: "auto" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-background shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="h-1 w-12 rounded-full bg-border" />
        </div>

        <div className="p-6 pb-10">
          {/* Header */}
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-alert/10">
                <Radio className="h-4 w-4 text-alert animate-pulse" />
              </div>
              <h2 className="font-display text-base font-bold">Share Nearby</h2>
            </div>
            <button
              onClick={onClose}
              className="rounded-full p-1 text-muted-foreground hover:text-foreground transition"
            >
              <XCircle className="h-5 w-5" />
            </button>
          </div>

          <AnimatePresence mode="wait">
            {/* IDLE — Ready to share */}
            {step === "idle" && (
              <motion.div
                key="idle"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4"
              >
                {/* Message preview */}
                <div className="w-full rounded-2xl border border-border bg-card p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    {msg.type} Alert
                  </p>
                  <p className="text-sm text-foreground leading-relaxed line-clamp-3">
                    {msg.content}
                  </p>
                  {msg.locationName && (
                    <p className="mt-2 text-xs text-safe font-medium">📍 {msg.locationName}</p>
                  )}
                </div>

                {/* Explanation */}
                <div className="w-full rounded-xl bg-secondary/40 px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-2 mb-1.5">
                    <Smartphone className="h-4 w-4 text-alert" />
                    <span className="text-xs font-bold text-foreground">One Tap Share</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Tap the button below to open your device's native sharing.
                    Use <strong>AirDrop</strong> (iOS) or <strong>Nearby Share</strong> (Android) to send to nearby devices.
                  </p>
                  <div className="mt-2 pt-2 border-t border-border/30 text-[9px] font-bold text-alert uppercase tracking-tight">
                    💡 Cross-Platform (iOS ↔ Android):
                    <span className="ml-1 text-muted-foreground lowercase font-medium">Use Bluetooth/Social Share, then use 'Scan &gt; Gallery' on the other device.</span>
                  </div>
                </div>

                {/* THE BIG BUTTON */}
                <button
                  onClick={shareNow}
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-alert py-4 text-base font-bold text-alert-foreground shadow-lg shadow-alert/25 transition active:scale-95"
                >
                  <Share2 className="h-5 w-5" />
                  Send to Nearby Devices
                </button>
              </motion.div>
            )}

            {/* SHARING — loading */}
            {step === "sharing" && (
              <motion.div
                key="sharing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4 py-10"
              >
                <Loader2 className="h-10 w-10 animate-spin text-alert" />
                <p className="text-sm font-medium text-muted-foreground">
                  Opening share dialog…
                </p>
              </motion.div>
            )}

            {/* SUCCESS */}
            {step === "success" && (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4 py-8"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-safe/10">
                  <CheckCircle className="h-8 w-8 text-safe" />
                </div>
                <p className="text-lg font-bold text-safe">Shared Successfully!</p>
                <p className="text-sm text-center text-muted-foreground">
                  The alert was sent to nearby devices. Recipients can re-share it further
                  to keep the mesh going.
                </p>
                <button
                  onClick={onClose}
                  className="w-full rounded-2xl bg-safe/10 py-3 text-sm font-semibold text-safe transition active:scale-95"
                >
                  Done
                </button>
              </motion.div>
            )}

            {/* FALLBACK — clipboard */}
            {step === "fallback" && (
              <motion.div
                key="fallback"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4 py-4"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-alert/10">
                  <Copy className="h-6 w-6 text-alert" />
                </div>
                <p className="text-sm font-semibold text-foreground">
                  Native sharing not available
                </p>
                <p className="text-sm text-center text-muted-foreground">
                  Your browser doesn't support direct sharing. Copy the message
                  and send it manually via any app.
                </p>
                <button
                  onClick={copyToClipboard}
                  className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold transition active:scale-95 ${
                    copied
                      ? "bg-safe/10 text-safe"
                      : "bg-foreground text-background"
                  }`}
                >
                  {copied ? (
                    <>
                      <CheckCircle className="h-4 w-4" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy Message to Clipboard
                    </>
                  )}
                </button>
                <button
                  onClick={onClose}
                  className="w-full rounded-2xl border border-border bg-card py-3 text-sm font-semibold transition active:scale-95"
                >
                  Close
                </button>
              </motion.div>
            )}

            {/* ERROR */}
            {step === "error" && (
              <motion.div
                key="error"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4 py-6"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
                  <XCircle className="h-7 w-7 text-destructive" />
                </div>
                <p className="text-sm font-semibold text-destructive">Something went wrong</p>
                <p className="text-sm text-center text-muted-foreground">{errorMsg}</p>
                <button
                  onClick={() => setStep("idle")}
                  className="w-full rounded-2xl bg-foreground py-3 text-sm font-semibold text-background transition active:scale-95"
                >
                  Try Again
                </button>
                <button
                  onClick={onClose}
                  className="w-full rounded-2xl border border-border bg-card py-3 text-sm font-semibold transition active:scale-95"
                >
                  Close
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
