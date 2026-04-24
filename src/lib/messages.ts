import { useEffect, useState, useSyncExternalStore } from "react";
import { db } from "./db";
import { Message, MessageType, TYPE_META } from "./types";

export { TYPE_META };
export type { Message, MessageType };

const listeners = new Set<() => void>();
let cachedMessages: Message[] = [];
let isInitialized = false;

const SERVER_SNAPSHOT: Message[] = [];

// Initial seed data
const SEED_DATA: Omit<Message, "id">[] = [
  {
    type: "alert",
    content: "Flash flood warning in Sector 7. Move to higher ground immediately.",
    timestamp: Date.now() - 1000 * 60 * 12,
    expiry: Date.now() + 1000 * 60 * 60 * 2,
  },
  {
    type: "safe",
    content: "Safe corridor confirmed via Hill Road → Community Center.",
    timestamp: Date.now() - 1000 * 60 * 38,
    expiry: Date.now() + 1000 * 60 * 60 * 5,
  },
  {
    type: "info",
    content: "Medical aid available at the school gymnasium until 9 PM.",
    timestamp: Date.now() - 1000 * 60 * 90,
    expiry: Date.now() + 1000 * 60 * 60 * 1,
  },
];

async function initStore() {
  if (isInitialized) return;
  
  const stored = await db.getAllMessages();
  if (stored.length === 0) {
    for (const m of SEED_DATA) {
      await db.addMessage({ ...m, id: crypto.randomUUID() });
    }
    cachedMessages = await db.getAllMessages();
  } else {
    cachedMessages = stored;
  }
  
  isInitialized = true;
  notify();
}

function notify() {
  listeners.forEach((l) => l());
}

async function refreshCache() {
  cachedMessages = await db.getAllMessages();
  notify();
}

if (typeof window !== "undefined") {
  initStore();
}

export const messageStore = {
  getSnapshot() {
    return cachedMessages;
  },
  getServerSnapshot() {
    return SERVER_SNAPSHOT;
  },
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  async add(msg: Omit<Message, "id" | "timestamp"> & { timestamp?: number }): Promise<Message> {
    const full: Message = {
      ...msg,
      id: crypto.randomUUID(),
      timestamp: msg.timestamp ?? Date.now(),
    };
    await db.addMessage(full);
    await refreshCache();
    return full;
  },
  async addUnique(msg: Message): Promise<{ message: Message; created: boolean }> {
    const exists = await db.messageExists(msg.id);
    if (exists) {
      return { message: msg, created: false };
    }
    await db.addMessage(msg);
    await refreshCache();
    return { message: msg, created: true };
  },
  async remove(id: string) {
    await db.deleteMessage(id);
    await refreshCache();
  },
  async pruneExpired(): Promise<number> {
    const count = await db.deleteExpiredMessages();
    if (count > 0) {
      await refreshCache();
    }
    return count;
  },
  async clearAll() {
    await db.clearAll();
    await refreshCache();
  },
};

export function useMessages(): Message[] {
  const data = useSyncExternalStore(
    messageStore.subscribe,
    messageStore.getSnapshot,
    messageStore.getServerSnapshot,
  );

  useEffect(() => {
    const t = setInterval(() => notify(), 60_000);
    return () => clearInterval(t);
  }, []);

  return data;
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

export function formatExpiry(expiry: number): string {
  const diff = expiry - Date.now();
  if (diff <= 0) return "expired";
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `expires in ${mins} min`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  if (hrs < 24) return remMin > 0 ? `expires in ${hrs}h ${remMin}m` : `expires in ${hrs}h`;
  return `expires in ${Math.floor(hrs / 24)}d`;
}

export function formatTimestamp(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ts).toLocaleString();
}
