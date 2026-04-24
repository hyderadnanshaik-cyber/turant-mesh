import { openDB, type IDBPDatabase } from "idb";
import type { Message } from "./types";

const DB_NAME = "turant_mesh_db";
const STORE_NAME = "messages";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB() {
  if (dbPromise) return dbPromise;

  dbPromise = openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("timestamp", "timestamp");
        store.createIndex("expiry", "expiry");
      }
    },
  });
  return dbPromise;
}

export const db = {
  async addMessage(message: Message): Promise<void> {
    const db = await getDB();
    await db.put(STORE_NAME, message);
  },

  async getAllMessages(): Promise<Message[]> {
    const db = await getDB();
    const messages = await db.getAll(STORE_NAME);
    return messages.sort((a, b) => b.timestamp - a.timestamp);
  },

  async getMessage(id: string): Promise<Message | undefined> {
    const db = await getDB();
    return db.get(STORE_NAME, id);
  },

  async deleteMessage(id: string): Promise<void> {
    const db = await getDB();
    await db.delete(STORE_NAME, id);
  },

  async deleteExpiredMessages(): Promise<number> {
    const db = await getDB();
    const now = Date.now();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const index = tx.store.index("expiry");
    let cursor = await index.openCursor(IDBKeyRange.upperBound(now));
    let count = 0;

    while (cursor) {
      await cursor.delete();
      count++;
      cursor = await cursor.continue();
    }
    await tx.done;
    return count;
  },

  async messageExists(id: string): Promise<boolean> {
    const db = await getDB();
    const count = await db.count(STORE_NAME, id);
    return count > 0;
  },

  async clearAll(): Promise<void> {
    const db = await getDB();
    await db.clear(STORE_NAME);
  }
};
