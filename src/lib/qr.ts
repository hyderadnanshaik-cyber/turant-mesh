import { Message, MessageType } from "./types";

export const QR_PREFIX = "TURANT_V2:";

export function encodeMessageForQR(msg: Message): string {
  const header = `*** TURANT ${msg.type.toUpperCase()} ***`;
  const text = msg.content;
  const meta = JSON.stringify({ i: msg.id, ts: msg.timestamp, e: msg.expiry, lat: msg.lat, lon: msg.lon, loc: msg.locationName, cp: msg.checkpoints, cat: msg.category });
  return `${header}\n${text}\n\n_TMETA:${meta}`;
}

export function decodeMessageFromQR(payload: string): Message | null {
  try {
    // Backwards compatibility with the old V2 format
    if (payload.startsWith(QR_PREFIX)) {
      const base64 = payload.slice(QR_PREFIX.length);
      const json = atob(base64);
      const data = JSON.parse(json);
      return {
        id: data.i,
        content: data.c,
        type: data.t as MessageType,
        timestamp: data.ts,
        expiry: data.e,
      };
    }

    // New format parsing: *** TURANT TYPE ***\nMessage Content\n\n_TMETA:{"i":...}
    if (!payload.includes("*** TURANT ")) return null;

    const metaMarker = "_TMETA:";
    const metaSplit = payload.lastIndexOf(metaMarker);
    if (metaSplit === -1) return null;

    const metaStr = payload.substring(metaSplit + metaMarker.length).trim();
    let meta;
    try {
      meta = JSON.parse(metaStr);
    } catch {
      return null;
    }

    const textPart = payload.substring(0, metaSplit).trim();
    const lines = textPart.split("\n");
    if (lines.length < 2) return null;

    const header = lines[0];
    const content = lines.slice(1).join("\n").trim();

    const typeStr = header.replace(/\*/g, "").replace("TURANT", "").trim().toLowerCase();
    if (!["alert", "info", "safe", "ack"].includes(typeStr)) return null;

    if (
      typeof meta.i !== "string" ||
      typeof meta.ts !== "number" ||
      typeof meta.e !== "number"
    ) {
      return null;
    }

    return {
      id: meta.i,
      content: content,
      type: typeStr as MessageType,
      timestamp: meta.ts,
      expiry: meta.e,
      lat: meta.lat,
      lon: meta.lon,
      locationName: meta.loc,
      checkpoints: meta.cp,
      category: meta.cat,
    };
  } catch (e) {
    console.error("Failed to decode QR message", e);
    return null;
  }
}
