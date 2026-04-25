import { motion, AnimatePresence } from "framer-motion";
import { Phone, MessageSquare, X, ShieldAlert, HeartPulse } from "lucide-react";
import { contactsStore } from "@/lib/contacts";
import { Message } from "@/lib/types";

interface Props {
  message: Message;
  open: boolean;
  onClose: () => void;
}

export function EmergencyRelayModal({ message, open, onClose }: Props) {
  const contacts = contactsStore.getAll();
  
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
          />
          
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            className="relative w-full max-w-sm rounded-[2.5rem] border border-destructive/20 bg-[hsl(225,22%,9%)] p-6 shadow-2xl overflow-hidden"
          >
            {/* Pulsing red background glow */}
            <div className="absolute -top-24 -left-24 h-48 w-48 rounded-full bg-destructive/10 blur-3xl" />
            
            <div className="flex flex-col items-center text-center">
              <div className="mb-6 relative">
                 <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive text-white glow-red shadow-xl">
                   <ShieldAlert className="h-8 w-8" strokeWidth={2.5} />
                 </div>
                 <div className="absolute -inset-2 rounded-2xl border-2 border-destructive animate-ping opacity-20" />
              </div>
              
              <h2 className="font-display text-2xl font-black tracking-tight text-foreground">Notify Contacts?</h2>
              <p className="mt-2 text-sm text-muted-foreground font-medium max-w-[220px]">
                Signal fused. Your emergency contacts should be notified immediately.
              </p>
            </div>

            <div className="mt-8 space-y-3">
              {contacts.length > 0 ? (
                <>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-1">Registered Contacts</p>
                  <div className="max-h-[220px] overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                    {contacts.map((c) => (
                      <a
                        key={c.id}
                        href={contactsStore.buildEmergencySms(c.phone, message.content, message.lat, message.lon)}
                        className="flex items-center gap-3 rounded-2xl bg-white/5 border border-white/5 p-3 transition-all active:scale-95 hover:bg-destructive/10 hover:border-destructive/20 group"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-destructive text-white font-black text-xs">
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 text-left min-w-0">
                          <p className="text-xs font-black text-foreground">{c.name}</p>
                          <p className="text-[10px] font-mono font-bold text-muted-foreground/60">{c.phone}</p>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-xl bg-destructive/20 px-3 py-2">
                           <MessageSquare className="h-3 w-3 text-destructive" />
                           <span className="text-[9px] font-black text-destructive uppercase">SMS</span>
                        </div>
                      </a>
                    ))}
                  </div>
                </>
              ) : (
                <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 p-8 text-center">
                  <HeartPulse className="mx-auto mb-4 h-10 w-10 text-muted-foreground/20" />
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">SOS Book Empty</p>
                  <a href="/contacts" onClick={(e) => { e.stopPropagation(); }} className="mt-4 inline-block text-xs font-bold text-destructive underline underline-offset-4">Add Contacts Now</a>
                </div>
              )}
            </div>

            <button
              onClick={onClose}
              className="mt-6 w-full rounded-2xl bg-secondary/50 py-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:bg-secondary active:scale-95 transition-all"
            >
              Continue to Details
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
