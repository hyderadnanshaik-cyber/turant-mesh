import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { contactsStore, type Contact } from "@/lib/contacts";
import { Users, Plus, Trash2, Phone, UserCheck, ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/contacts")({
  head: () => ({
    meta: [
      { title: "Emergency Contacts — TURANT" },
      { name: "description", content: "Manage your offline emergency contacts." },
    ],
  }),
  component: ContactsPage,
});

function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setContacts(contactsStore.getAll());
  }, []);

  const handleAdd = () => {
    if (!name.trim()) { setError("Name is required."); return; }
    if (!phone.trim() || !/^\+?[\d\s\-]{7,15}$/.test(phone.trim())) {
      setError("Enter a valid phone number.");
      return;
    }
    const c = contactsStore.add({ name: name.trim(), phone: phone.trim() });
    setContacts((prev) => [...prev, c]);
    setName(""); setPhone(""); setAdding(false); setError(null);
  };

  const handleRemove = (id: string) => {
    contactsStore.remove(id);
    setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <AppShell title="Emergency Contacts" back>
      {/* Header Info */}
      <div className="mb-6 rounded-3xl border border-border bg-secondary/20 p-5 flex gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Offline Relay</p>
          <p className="text-sm font-medium text-foreground leading-snug">
            When you trigger an SOS, contacts are alerted via native SMS — no internet required.
          </p>
        </div>
      </div>

      {/* Add Contact Panel */}
      <div className="mb-6">
        {!adding ? (
          <button
            onClick={() => setAdding(true)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-secondary/20 py-5 text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:border-foreground hover:text-foreground transition-all active:scale-95"
          >
            <Plus className="h-4 w-4" /> Add Emergency Contact
          </button>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-border bg-secondary/30 p-5 space-y-4"
          >
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">New Contact</p>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Muhammad Furqan"
                  className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground placeholder:text-muted-foreground/50 outline-none focus:border-foreground/50 transition-all"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Phone (with country code)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground placeholder:text-muted-foreground/50 outline-none focus:border-foreground/50 transition-all"
                />
              </div>
            </div>

            {error && <p className="text-[10px] font-black text-destructive uppercase tracking-widest">{error}</p>}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button onClick={() => { setAdding(false); setError(null); setName(""); setPhone(""); }} className="rounded-2xl border border-border bg-secondary/50 py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground transition-all active:scale-95">
                Cancel
              </button>
              <button onClick={handleAdd} className="rounded-2xl bg-foreground py-3 text-[10px] font-black uppercase tracking-widest text-background transition-all active:scale-95 shadow-xl">
                Save Contact
              </button>
            </div>
          </motion.div>
        )}
      </div>

      {/* Contacts List */}
      {contacts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-secondary/20 py-16 text-center">
          <Users className="h-10 w-10 text-muted-foreground/30 mb-4" />
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">No contacts yet</p>
          <p className="text-xs text-muted-foreground/60 mt-2 max-w-[200px]">Add emergency contacts to alert them instantly with one tap when SOS fires.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-1">
            {contacts.length} Contact{contacts.length !== 1 ? "s" : ""} Registered
          </p>
          <AnimatePresence>
            {contacts.map((c) => (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }}
                className="group flex items-center gap-4 rounded-[1.5rem] border border-border bg-secondary/30 p-4 transition-all hover:bg-secondary/50"
              >
                {/* Avatar */}
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/10 text-foreground font-black text-sm">
                  {c.name.charAt(0).toUpperCase()}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-foreground truncate">{c.name}</p>
                  <p className="text-[10px] font-mono font-bold text-muted-foreground/70 tracking-wider">{c.phone}</p>
                </div>

                <div className="flex items-center gap-2">
                  {/* Quick call */}
                  <a
                    href={`tel:${c.phone}`}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-safe/10 text-safe transition-all hover:bg-safe/20 active:scale-90"
                    title="Call"
                  >
                    <Phone className="h-4 w-4" />
                  </a>
                  {/* Delete */}
                  <button
                    onClick={() => handleRemove(c.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-destructive/10 text-destructive transition-all hover:bg-destructive/20 active:scale-90 opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </AppShell>
  );
}
