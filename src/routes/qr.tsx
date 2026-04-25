import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { motion, AnimatePresence } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { TypeBadge } from "@/components/TypeBadge";
import { encodeMessageForQR } from "@/lib/qr";
import { useMessages } from "@/lib/messages";
import type { Message } from "@/lib/db";
import { Share2, RefreshCw, QrCode as QrIcon, Radio } from "lucide-react";
import { z } from "zod";
import { NearbyShare } from "@/components/NearbyShare";

const search = z.object({ id: z.string().optional(), autoShare: z.boolean().optional() });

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

function QrPage() {
  const { id, autoShare } = Route.useSearch();
  const messages = useMessages();
  const [selectedId, setSelectedId] = useState<string | undefined>(id ?? messages[0]?.id);

  useEffect(() => {
    if (id) setSelectedId(id);
  }, [id]);

  const message = messages.find((m) => m.id === selectedId);

  return (
    <AppShell title="QR Broadcast" back>
      {!message ? (
        <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary">
            <QrIcon className="h-6 w-6 text-muted-foreground" />
          </div>
          <h3 className="mt-4 font-display text-lg font-semibold">No message selected</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Create a message first, then come back to share it.
          </p>
          <Link
            to="/create"
            className="mt-5 rounded-xl bg-alert px-5 py-2.5 text-sm font-semibold text-alert-foreground"
          >
            Compose Message
          </Link>
        </div>
      ) : (
        <QrView msg={message} autoShare={autoShare} />
      )}

      {messages.length > 1 && (
        <section className="mt-8">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Or pick another
          </h3>
          <div className="space-y-2">
            {messages.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelectedId(m.id)}
                className={`flex w-full items-start gap-3 rounded-xl border-2 p-3 text-left transition ${
                  m.id === selectedId
                    ? "border-foreground bg-card"
                    : "border-transparent bg-secondary/60"
                }`}
              >
                <TypeBadge type={m.type} />
                <p className="flex-1 truncate text-sm">{m.content}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}

function QrView({ msg, autoShare }: { msg: Message; autoShare?: boolean }) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [nearbyOpen, setNearbyOpen] = useState(false);

  const generate = async () => {
    setGenerating(true);
    try {
      const url = await QRCode.toDataURL(encodeMessageForQR(msg), {
        width: 600,
        margin: 1,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msg.id]);

  useEffect(() => {
    if (autoShare && dataUrl) {
      // Small timeout guarantees the UI transition before prompting OS block
      const t = setTimeout(() => share(), 300);
      return () => clearTimeout(t);
    }
  }, [autoShare, dataUrl]);

  const share = async () => {
    const text = `[TURANT ${msg.type.toUpperCase()}] ${msg.content}`;
    if (navigator.share) {
      try {
        if (dataUrl) {
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          const file = new File([blob], "turant-qr.png", { type: "image/png" });
          
          try {
             await navigator.share({ title: "TURANT message", text, files: [file] });
             return;
          } catch {
             await navigator.share({ title: "TURANT message", text });
             return;
          }
        }
        await navigator.share({ title: "TURANT message", text });
      } catch (e) {
        console.error("Share failed", e);
      }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      alert("Copied to clipboard");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <TypeBadge type={msg.type} size="md" />
        <span className="text-xs text-muted-foreground">Show to receiver</span>
      </div>

      <motion.div
        key={msg.id}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="relative overflow-hidden rounded-3xl border border-border bg-white p-5 shadow-xl"
      >
        {dataUrl ? (
          <img src={dataUrl} alt="QR code" className="h-auto w-full rounded-xl" />
        ) : (
          <div className="aspect-square w-full animate-pulse rounded-xl bg-muted" />
        )}
      </motion.div>

      <p className="rounded-2xl bg-card p-4 text-sm leading-relaxed text-card-foreground border border-border">
        {msg.content}
      </p>

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={generate}
          disabled={generating}
          className="flex items-center justify-center gap-2 rounded-2xl border-2 border-border bg-card py-3 text-sm font-semibold transition active:scale-95"
        >
          <RefreshCw className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
          Regenerate
        </button>
        <button
          onClick={share}
          className="flex items-center justify-center gap-2 rounded-2xl bg-foreground py-3 text-sm font-semibold text-background transition active:scale-95"
        >
          <Share2 className="h-4 w-4" />
          Share
        </button>
      </div>

      {/* Share Nearby button */}
      <button
        onClick={() => setNearbyOpen(true)}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-alert/30 bg-alert/5 py-3 text-sm font-semibold text-alert transition hover:bg-alert/10 active:scale-95"
      >
        <Radio className="h-4 w-4" />
        Share with Nearby Devices
      </button>

      {/* Nearby Share modal */}
      <AnimatePresence>
        {nearbyOpen && (
          <NearbyShare msg={msg} onClose={() => setNearbyOpen(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
