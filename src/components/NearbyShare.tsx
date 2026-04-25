import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Radio, Scan, CheckCircle, XCircle, Loader2, Wifi } from "lucide-react";
import QRCode from "qrcode";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { DecodeHintType, BarcodeFormat } from "@zxing/library";
import type { IScannerControls } from "@zxing/browser";
import type { Message } from "@/lib/db";
import {
  isWebRTCSupported,
  createOfferSession,
  completeOfferWithAnswer,
  sendMessageViaSession,
  waitForChannelOpen,
  isNearbyAnswer,
} from "@/lib/nearby";
import type { NearbySession } from "@/lib/nearby";

type Step =
  | "init"
  | "offer-ready"
  | "scan-answer"
  | "connecting"
  | "sending"
  | "success"
  | "error"
  | "unsupported";

interface Props {
  msg: Message;
  onClose: () => void;
}

export function NearbyShare({ msg, onClose }: Props) {
  const [step, setStep] = useState<Step>("init");
  const [offerQR, setOfferQR] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const sessionRef = useRef<NearbySession | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const answeredRef = useRef(false);

  // Step 1: Initialize WebRTC offer
  useEffect(() => {
    if (!isWebRTCSupported()) {
      setStep("unsupported");
      return;
    }

    let cancelled = false;

    const init = async () => {
      try {
        const { session, offerPayload } = await createOfferSession((received) => {
          console.log("NearbyShare: received via channel", received);
        });

        if (cancelled) {
          session.pc.close();
          return;
        }

        sessionRef.current = session;

        const qrUrl = await QRCode.toDataURL(offerPayload, {
          width: 500,
          margin: 1,
          errorCorrectionLevel: "L",
          color: { dark: "#0f172a", light: "#ffffff" },
        });

        if (cancelled) return;
        setOfferQR(qrUrl);
        setStep("offer-ready");
      } catch {
        if (!cancelled) {
          setErrorMsg("Failed to create peer connection.");
          setStep("error");
        }
      }
    };

    init();

    return () => {
      cancelled = true;
      sessionRef.current?.pc.close();
      sessionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cleanup scanner on unmount
  useEffect(() => {
    return () => {
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, []);

  const stopScanner = useCallback(() => {
    controlsRef.current?.stop();
    controlsRef.current = null;
  }, []);

  const startScanAnswer = useCallback(() => {
    setStep("scan-answer");
    answeredRef.current = false;
  }, []);

  // Initialize scanner when reaching the scan-answer step
  useEffect(() => {
    if (step !== "scan-answer") return;

    let stopped = false;
    const initScanner = async () => {
      // Small delay to ensure DOM is ready and animations settle
      await new Promise((r) => setTimeout(r, 250));
      if (stopped || !videoRef.current) return;

      try {
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints);

        const controls = await reader.decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: "environment" } } },
          videoRef.current,
          async (result) => {
            if (!result || answeredRef.current || stopped) return;
            const text = result.getText();

            if (isNearbyAnswer(text) && sessionRef.current) {
              answeredRef.current = true;
              stopScanner();
              setStep("connecting");

              try {
                await completeOfferWithAnswer(sessionRef.current, text);
                const channel = sessionRef.current.channel;
                if (!channel) throw new Error("No data channel");

                await waitForChannelOpen(channel);
                setStep("sending");

                const sent = sendMessageViaSession(sessionRef.current, msg);
                if (sent) {
                  setStep("success");
                } else {
                  throw new Error("send() returned false");
                }
              } catch (err) {
                setErrorMsg("Connection established but message failed to send.");
                setStep("error");
              }
            }
          }
        );

        if (stopped) {
          controls.stop();
        } else {
          controlsRef.current = controls;
        }
      } catch (err) {
        if (!stopped) {
          setErrorMsg("Camera access denied or unavailable.");
          setStep("error");
        }
      }
    };

    initScanner();

    return () => {
      stopped = true;
      stopScanner();
    };
  }, [step, msg, stopScanner]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-background shadow-2xl"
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

          {/* Step indicator */}
          <div className="mb-5 flex items-center gap-1.5">
            {(["offer-ready", "scan-answer", "connecting", "sending", "success"] as Step[]).map(
              (s, i) => {
                const stepIndex =
                  step === "offer-ready"
                    ? 0
                    : step === "scan-answer"
                    ? 1
                    : step === "connecting" || step === "sending"
                    ? 2
                    : step === "success"
                    ? 3
                    : -1;
                return (
                  <div
                    key={i}
                    className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                      i <= stepIndex ? "bg-alert" : "bg-border"
                    }`}
                  />
                );
              }
            )}
          </div>

          <AnimatePresence mode="wait">
            {/* INIT */}
            {step === "init" && (
              <motion.div
                key="init"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4 py-10"
              >
                <Loader2 className="h-10 w-10 animate-spin text-alert" />
                <p className="text-sm font-medium text-muted-foreground">
                  Setting up peer connection…
                </p>
              </motion.div>
            )}

            {/* OFFER READY — show QR to receiver */}
            {step === "offer-ready" && (
              <motion.div
                key="offer"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4"
              >
                <p className="text-sm text-center text-muted-foreground">
                  <strong className="text-foreground">Step 1:</strong> Show this QR code to the
                  nearby device — they should open the{" "}
                  <strong className="text-foreground">Scan</strong> page to receive it.
                </p>
                {offerQR && (
                  <div className="rounded-2xl bg-white p-4 shadow-lg border border-border">
                    <img src={offerQR} alt="Connection offer QR" className="h-52 w-52" />
                  </div>
                )}
                <div className="w-full rounded-xl border border-border bg-secondary/40 px-4 py-2.5 text-[11px] text-muted-foreground flex items-center gap-2">
                  <Wifi className="h-3.5 w-3.5 shrink-0" />
                  Works over local Wi-Fi · No internet required
                </div>
                <button
                  onClick={startScanAnswer}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-foreground py-3.5 text-sm font-bold text-background transition active:scale-95"
                >
                  <Scan className="h-4 w-4" />
                  Step 2: Scan Their Response QR
                </button>
              </motion.div>
            )}

            {/* SCAN ANSWER */}
            {step === "scan-answer" && (
              <motion.div
                key="scan"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4"
              >
                <p className="text-sm text-center text-muted-foreground">
                  Point your camera at the <strong className="text-foreground">response QR</strong>{" "}
                  shown on the receiving device.
                </p>
                <div className="relative w-full overflow-hidden rounded-2xl bg-black aspect-square max-h-64">
                  <video
                    ref={videoRef}
                    className="h-full w-full object-cover"
                    autoPlay
                    muted
                    playsInline
                  />
                  {/* Viewfinder overlay */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="relative h-40 w-40">
                      {["top-left", "top-right", "bottom-left", "bottom-right"].map((pos) => (
                        <div
                          key={pos}
                          className={`absolute h-6 w-6 border-2 border-alert ${
                            pos.includes("top") ? "top-0" : "bottom-0"
                          } ${pos.includes("left") ? "left-0" : "right-0"} ${
                            pos === "top-left"
                              ? "border-r-0 border-b-0 rounded-tl-lg"
                              : pos === "top-right"
                              ? "border-l-0 border-b-0 rounded-tr-lg"
                              : pos === "bottom-left"
                              ? "border-r-0 border-t-0 rounded-bl-lg"
                              : "border-l-0 border-t-0 rounded-br-lg"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground animate-pulse">
                  Scanning for response…
                </p>
              </motion.div>
            )}

            {/* CONNECTING / SENDING */}
            {(step === "connecting" || step === "sending") && (
              <motion.div
                key="connecting"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4 py-10"
              >
                <Loader2 className="h-10 w-10 animate-spin text-alert" />
                <p className="text-sm font-medium">
                  {step === "connecting" ? "Establishing connection…" : "Transmitting message…"}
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
                <p className="text-lg font-bold text-safe">Message Transmitted!</p>
                <p className="text-sm text-center text-muted-foreground">
                  The alert was sent peer-to-peer to the nearby device — completely offline.
                </p>
                <button
                  onClick={onClose}
                  className="w-full rounded-2xl bg-safe/10 py-3 text-sm font-semibold text-safe transition active:scale-95"
                >
                  Done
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
                <p className="text-sm font-semibold text-destructive">Connection Failed</p>
                <p className="text-sm text-center text-muted-foreground">{errorMsg}</p>
                <div className="w-full rounded-xl border border-dashed border-border bg-card p-4 text-sm text-center text-muted-foreground">
                  💡 Use the <strong>QR code</strong> above to share instead — it always works!
                </div>
                <button
                  onClick={onClose}
                  className="w-full rounded-2xl border border-border bg-card py-3 text-sm font-semibold transition active:scale-95"
                >
                  Close
                </button>
              </motion.div>
            )}

            {/* UNSUPPORTED */}
            {step === "unsupported" && (
              <motion.div
                key="unsupported"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4 py-6"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
                  <XCircle className="h-7 w-7 text-destructive" />
                </div>
                <p className="text-sm font-semibold">Nearby Sharing Not Supported</p>
                <p className="text-sm text-center text-muted-foreground">
                  Your browser doesn't support WebRTC peer connections. Try Chrome or Edge.
                </p>
                <div className="w-full rounded-xl border border-dashed border-border bg-card p-4 text-sm text-center text-muted-foreground">
                  💡 Use the <strong>QR code</strong> above to share instead — it always works!
                </div>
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
