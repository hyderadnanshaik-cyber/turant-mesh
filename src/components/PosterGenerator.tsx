import { Message } from "@/lib/types";
import { encodeMessageForQR } from "@/lib/qr";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { motion } from "framer-motion";
import { X, Printer, MapPin, Clock, ShieldCheck } from "lucide-react";

interface Props {
  message: Message;
  onClose: () => void;
}

export function PosterGenerator({ message, onClose }: Props) {
  const [qrUrl, setQrUrl] = useState("");

  useEffect(() => {
    const payload = encodeMessageForQR(message);
    QRCode.toDataURL(payload, { 
      width: 800, 
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" } 
    }).then(setQrUrl);
  }, [message]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[500] flex flex-col bg-background p-4 print:p-0 overflow-auto"
    >
      {/* UI Controls (Hidden on print) */}
      <div className="flex items-center justify-between mb-8 print:hidden">
        <button 
          onClick={onClose}
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-muted-foreground"
        >
          <X className="h-6 w-6" />
        </button>
        <div className="text-center">
          <h2 className="text-sm font-black uppercase tracking-widest">Communal Node Poster</h2>
          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">A4 High-Contrast Format</p>
        </div>
        <button 
          onClick={handlePrint}
          className="flex h-12 px-6 items-center justify-center gap-2 rounded-2xl bg-foreground text-background font-black uppercase tracking-widest text-[10px]"
        >
          <Printer className="h-4 w-4" />
          Print / PDF
        </button>
      </div>

      {/* Printable Poster Area */}
      <div className="mx-auto w-full max-w-[210mm] min-h-[297mm] bg-white text-black p-[20mm] shadow-2xl print:shadow-none border border-black/5 print:border-none">
        
        {/* Poster Header */}
        <div className="border-b-[4px] border-black pb-8 mb-12 flex justify-between items-end">
          <div>
            <h1 className="text-6xl font-black tracking-tighter uppercase mb-2">TURANT</h1>
            <p className="text-xl font-bold tracking-[0.2em] uppercase opacity-70">Emergency Information Node</p>
          </div>
          <div className="text-right">
             <div className="inline-block bg-black text-white px-4 py-1 text-sm font-black uppercase tracking-widest mb-2">
                SIGNAL TYPE: {message.type.toUpperCase()}
             </div>
             <p className="text-sm font-bold opacity-50 uppercase tracking-widest">Broadcast Date: {new Date(message.timestamp).toLocaleDateString()}</p>
          </div>
        </div>

        {/* Content Section */}
        <div className="mb-16">
          <div className="bg-black/5 p-8 rounded-3xl border border-black/10 mb-8">
             <p className="text-4xl font-bold leading-tight tracking-tight">
               "{message.content}"
             </p>
          </div>

          {message.checkpoints && message.checkpoints.length > 0 && (
             <div className="mb-8">
                <h3 className="text-sm font-black uppercase tracking-widest mb-4 border-b border-black/10 pb-2">Tactical Navigation Path</h3>
                <div className="space-y-4">
                  {message.checkpoints.map((cp, idx) => (
                    <div key={cp.id} className="flex gap-4 items-start">
                      <div className="h-8 w-8 shrink-0 flex items-center justify-center bg-black text-white rounded-full font-black text-sm">
                        {idx + 1}
                      </div>
                      <p className="text-xl font-bold pt-0.5">{cp.text}</p>
                    </div>
                  ))}
                </div>
             </div>
          )}
        </div>

        {/* QR Section */}
        <div className="flex flex-col items-center justify-center border-2 border-dashed border-black/20 rounded-[3rem] p-12 mb-16">
           <img src={qrUrl} alt="Mesh QR Beacon" className="w-[120mm] h-[120mm] mb-8" />
           <div className="text-center max-w-[150mm]">
              <h2 className="text-4xl font-black uppercase tracking-tighter mb-4">Scan to Sync</h2>
              <p className="text-lg font-bold leading-relaxed opacity-70">
                Open the **TURANT App**, go to **Radar**, and scan this code to import this update and help relay it to other rescuers.
              </p>
           </div>
        </div>

        {/* Metadata Footer */}
        <div className="grid grid-cols-2 gap-8 border-t border-black/10 pt-8 mt-auto">
           <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-black/5 flex items-center justify-center">
                 <MapPin className="h-6 w-6" />
              </div>
              <div>
                 <p className="text-[10px] font-black uppercase tracking-widest opacity-40">GPS Fix</p>
                 <p className="font-mono font-bold text-lg">{message.lat?.toFixed(5) ?? "0.000"}, {message.lon?.toFixed(5) ?? "0.000"}</p>
              </div>
           </div>
           <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-black/5 flex items-center justify-center">
                 <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                 <p className="text-[10px] font-black uppercase tracking-widest opacity-40">Verification</p>
                 <p className="font-bold text-lg uppercase tracking-tight">Authentic Mesh Payload</p>
              </div>
           </div>
        </div>

        <div className="mt-12 text-center text-[10px] font-black uppercase tracking-[0.4em] opacity-20">
           TURANT MESH PROTOCOL v1.2.5 · ZERO INFRASTRUCTURE · OFFLINE FIRST
        </div>

      </div>

      {/* Global CSS for Print */}
      <style>{`
        @media print {
          body { background: white !important; }
          .print\\:hidden { display: none !important; }
          @page { size: A4; margin: 0; }
        }
      `}</style>
    </motion.div>
  );
}
