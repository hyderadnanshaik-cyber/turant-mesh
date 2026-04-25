import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Radio, CheckCircle, Loader2 } from "lucide-react";
import QRCode from "qrcode";
import { messageStore } from "@/lib/messages";
import {
  createAnswerSession,
  isNearbyOffer,
} from "@/lib/nearby";
import type { Message } from "@/lib/db";

import { playEmergencyAlarm, vibrateSOS } from "@/lib/sound";

type Step = "creating-answer" | "answer-ready" | "waiting" | "received" | "error";

interface Props {
  offerPayload: string;
  onDone: (msg: Message) => void;
  onCancel: () => void;
}

export function NearbyReceive({ offerPayload, onDone, onCancel }: Props) {
  const [step, setStep] = useState<Step>("creating-answer");
  const [answerQR, setAnswerQR] = useState("");
  const [receivedMsg, setReceivedMsg] = useState<Message | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const pcRef = useRef<RTCPeerConnection | null>(null);

  useEffect(() => {
    if (!isNearbyOffer(offerPayload)) {
      setErrorMsg("Invalid nearby offer detected.");
      setStep("error");
      return;
    }

    let cancelled = false;

    const init = async () => {
      try {
        const { session, answerPayload } = await createAnswerSession(
          offerPayload,
          // onReceiveMessage
          async (msg) => {
            if (cancelled) return;
            // Deduplicate and store
            await messageStore.addUnique(msg);
            
            // SOS ALERT TRIGGER
            if (msg.type === "alert") {
              playEmergencyAlarm(2.5).catch(console.warn);
              vibrateSOS();
            }

            setReceivedMsg(msg);
            setStep("received");
            onDone(msg);
          },
          // onChannelOpen
          () => {
            if (!cancelled) setStep("waiting");
          }
        );

        if (cancelled) {
          session.pc.close();
          return;
        }

        pcRef.current = session.pc;

        const qrUrl = await QRCode.toDataURL(answerPayload, {
          width: 500,
          margin: 1,
          errorCorrectionLevel: "L",
          color: { dark: "#0f172a", light: "#ffffff" },
        });

        if (cancelled) return;
        setAnswerQR(qrUrl);
        setStep("answer-ready");
      } catch {
        if (!cancelled) {
          setErrorMsg("Failed to process the nearby share request.");
          setStep("error");
        }
      }
    };

    init();

    return () => {
      cancelled = true;
      pcRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerPayload]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="rounded-3xl border border-alert/30 bg-card/80 p-5 backdrop-blur"
    >
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-alert/10">
          <Radio className="h-4 w-4 text-alert animate-pulse" />
        </div>
        <div>
          <p className="text-sm font-bold text-foreground">Nearby Share Detected</p>
          <p className="text-[11px] text-muted-foreground">Another device wants to send you a message</p>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {step === "creating-answer" && (
          <motion.div
            key="creating"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-3 py-6"
          >
            <Loader2 className="h-8 w-8 animate-spin text-alert" />
            <p className="text-sm text-muted-foreground">Generating response…</p>
          </motion.div>
        )}

        {step === "answer-ready" && (
          <motion.div
            key="answer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-4"
          >
            <p className="text-sm text-center text-muted-foreground">
              <strong className="text-foreground">Show this QR</strong> to the sender's device.
              They will scan it to complete the connection and send the message.
            </p>
            {answerQR && (
              <div className="rounded-2xl bg-white p-4 shadow-lg border border-border">
                <img src={answerQR} alt="Connection answer QR" className="h-52 w-52" />
              </div>
            )}
            <p className="text-[11px] text-center text-muted-foreground bg-secondary/60 rounded-xl px-4 py-2 w-full">
              Waiting for sender to scan this…
            </p>
          </motion.div>
        )}

        {step === "waiting" && (
          <motion.div
            key="waiting"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-3 py-6"
          >
            <Loader2 className="h-8 w-8 animate-spin text-alert" />
            <p className="text-sm font-medium">Connection established</p>
            <p className="text-xs text-muted-foreground animate-pulse">Receiving message…</p>
          </motion.div>
        )}

        {step === "received" && receivedMsg && (
          <motion.div
            key="received"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-4 py-4"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-safe/10">
              <CheckCircle className="h-7 w-7 text-safe" />
            </div>
            <p className="text-base font-bold text-safe">Message Received!</p>
            <div className="w-full rounded-2xl border border-border bg-background p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                {receivedMsg.type}
              </p>
              <p className="text-sm font-medium text-foreground line-clamp-3">
                {receivedMsg.content}
              </p>
            </div>
            <p className="text-xs text-muted-foreground text-center">
              Saved to your local feed. You can share it further via QR.
            </p>
          </motion.div>
        )}

        {step === "error" && (
          <motion.div
            key="error"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-center"
          >
            <p className="text-sm font-semibold text-destructive mb-1">Failed</p>
            <p className="text-xs text-muted-foreground">{errorMsg}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={onCancel}
        className="mt-4 w-full rounded-xl border border-border bg-card py-2.5 text-sm font-semibold text-muted-foreground transition active:scale-95"
      >
        {step === "received" ? "Close" : "Cancel"}
      </button>
    </motion.div>
  );
}
