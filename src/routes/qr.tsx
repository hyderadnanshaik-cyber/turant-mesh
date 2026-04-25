import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { motion, AnimatePresence } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { encodeMessageForQR } from "@/lib/qr";
import { useMessages } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { Share2, RefreshCw, QrCode as QrIcon, Radio, AlertTriangle, Info, CheckCircle, UserCheck } from "lucide-react";
import { z } from "zod";
import { NearbyShare } from "@/components/NearbyShare";

const search = z.object({ id: z.string().optional() });

export const Route = createFileRoute("/qr")({
  validateSearch: search,
  head: () => ({
    meta: [
      { title: "QR Broadcast — TURANT" },
      { name: "description", content: "Share a message offline by displaying its QR code." },
    ],
  }),
  component: QrPage,
});

const TYPE_MAP = {
  alert: { icon: AlertTriangle, color: "text-destructive", bg: "bg-destructive/10 border-destructive/20", glow: "glow-red" },
  info: { icon: Info, color: "text-info", bg: "bg-info/10 border-info/20", glow: "glow-blue" },
  safe: { icon: CheckCircle, color: "text-safe", bg: "bg-safe/10 border-safe/20", glow: "glow-green" },
  ack: { icon: UserCheck, color: "text-safe", bg: "bg-safe/10 border-safe/20", glow: "glow-green" },
};

function QrPage() {
  const { id } = Route.useSearch();
  const messages = useMessages();
  const [selectedId, setSelectedId] = useState<string | undefined>(id ?? messages[0]?.id);

  useEffect(() => {
    if (id) setSelectedId(id);
  }, [id]);

  const message = messages.find((m) => m.id === selectedId);

  return (
    <AppShell title="QR Broadcaster" back>
      {!message ? (
        <div className="mt-10 flex flex-col items-center rounded-3xl border border-dashed border-border bg-card/30 px-6 py-16 text-center">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary">
            <QrIcon className="h-8 w-8 text-muted-foreground/50" />
          </div>
          <h3 className="font-display text-xl font-black tracking-tight text-foreground">No payload selected</h3>
          <p className="mt-2 text-sm text-muted-foreground font-medium">
            Draft a signal first to generate a mesh QR code.
          </p>
          <Link
            to="/create"
            className="mt-8 rounded-2xl bg-foreground px-8 py-4 text-xs font-black uppercase tracking-widest text-background transition-all active:scale-95"
          >
            Draft Signal
          </Link>
        </div>
      ) : (
        <QrView msg={message} />
      )}

      {messages.length > 1 && (
        <section className="mt-10">
          <h3 className="mb-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Other Active Payloads
          </h3>
          <div className="space-y-3">
            {messages.map((m) => {
              const active = m.id === selectedId;
              const T = TYPE_MAP[m.type];
              const Icon = T.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => setSelectedId(m.id)}
                  className={`flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-left transition-all active:scale-95 ${
                    active
                      ? `border-border/60 bg-secondary ${T.glow}`
                      : "border-transparent bg-secondary/30 hover:bg-secondary/50"
                  }`}
                >
                  <div className={`flex shrink-0 items-center justify-center rounded-xl p-2 ${T.bg}`}>
                    <Icon className={`h-5 w-5 ${T.color}`} />
                  </div>
                  <p className={`flex-1 truncate text-sm font-medium ${active ? "text-foreground" : "text-muted-foreground"}`}>
                    {m.content}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </AppShell>
  );
}

function QrView({ msg }: { msg: Message }) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [nearbyOpen, setNearbyOpen] = useState(false);
  const T = TYPE_MAP[msg.type];
  const Icon = T.icon;

  const generate = async () => {
    setGenerating(true);
    try {
      const url = await QRCode.toDataURL(encodeMessageForQR(msg), {
        width: 600,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#0f172a", light: "#ffffff" },
      });
      setDataUrl(url);
    } catch (e) {
      console.error("QR generation failed", e);
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    generate();
  }, [msg.id]);

  const share = async () => {
    const text = `[TURANT ${msg.type.toUpperCase()}] ${msg.content}`;
    if (navigator.share) {
      try {
        if (dataUrl) {
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          const file = new File([blob], "turant-qr.png", { type: "image/png" });
          try {
             await navigator.share({ title: "TURANT payload", text, files: [file] });
             return;
          } catch {
             await navigator.share({ title: "TURANT payload", text });
             return;
          }
        }
        await navigator.share({ title: "TURANT payload", text });
      } catch (e) {}
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Badge */}
      <div className="flex items-center justify-between px-1">
        <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 ${T.bg}`}>
          <Icon className={`h-4 w-4 ${T.color}`} strokeWidth={2.5} />
          <span className={`text-[10px] font-black uppercase tracking-widest ${T.color}`}>
            {msg.type} Payload
          </span>
        </div>
        <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Optical Link</span>
      </div>

      {/* The QR Code */}
      <motion.div
        key={msg.id}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className={`relative overflow-hidden rounded-[2.5rem] bg-white p-5 shadow-2xl ${T.glow} border-[4px] border-white/10`}
      >
        {dataUrl ? (
          <img src={dataUrl} alt="QR code" className="h-auto w-full rounded-2xl" />
        ) : (
          <div className="aspect-square w-full animate-pulse rounded-2xl bg-slate-200" />
        )}
      </motion.div>

      {/* Message Info Box */}
      <p className="rounded-2xl border border-border bg-secondary/50 p-5 text-sm font-medium leading-relaxed text-foreground">
        {msg.content}
      </p>

      {/* Actions */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={generate}
          disabled={generating}
          className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-secondary/60 py-4 text-xs font-black uppercase tracking-widest text-foreground transition-all hover:bg-secondary active:scale-95"
        >
          <RefreshCw className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
          Refresh
        </button>
        <button
          onClick={share}
          className="flex items-center justify-center gap-2 rounded-2xl bg-foreground py-4 text-xs font-black uppercase tracking-widest text-background transition-all active:scale-95"
        >
          <Share2 className="h-4 w-4" />
          Share PNG
        </button>
      </div>

      {/* Share Nearby */}
      <button
        onClick={() => setNearbyOpen(true)}
        className="group relative flex w-full flex-col items-center justify-center overflow-hidden rounded-[2rem] border border-info/30 bg-info/10 py-5 text-info transition-all active:scale-95"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-info/10 to-transparent translate-x-[-100%] group-hover:animate-[shimmer_1.5s_infinite]" />
        <Radio className="mb-2 h-6 w-6 glow-blue" />
        <span className="text-xs font-black uppercase tracking-widest">Share via Nearby Mesh</span>
      </button>

      {/* Nearby Modal */}
      <AnimatePresence>
        {nearbyOpen && <NearbyShare msg={msg} onClose={() => setNearbyOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
