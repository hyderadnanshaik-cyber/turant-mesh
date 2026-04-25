import { Message, MessageType } from "./types";

export const QR_PREFIX = "TURANT_V2:";

export function encodeMessageForQR(msg: Message): string {
  const header = `*** TURANT ${msg.type.toUpperCase()} ***`;
  const text = msg.content;
  const meta = JSON.stringify({ i: msg.id, ts: msg.timestamp, e: msg.expiry, lat: msg.lat, lon: msg.lon, loc: msg.locationName });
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

    // New format parsing
    if (!payload.startsWith("*** TURANT ")) return null;

    const metaSplit = payload.lastIndexOf("\n\n_TMETA:");
    if (metaSplit === -1) return null;

    const textPart = payload.substring(0, metaSplit);
    const headerEnd = textPart.indexOf("\n");
    if (headerEnd === -1) return null;

    const header = textPart.substring(0, headerEnd);
    const content = textPart.substring(headerEnd + 1);

    const typeStr = header.replace("*** TURANT ", "").replace(" ***", "").toLowerCase();
    if (!["alert", "info", "safe"].includes(typeStr)) return null;

    const metaStr = payload.substring(metaSplit + 10); // length of "\n\n_TMETA:"
    const meta = JSON.parse(metaStr);

    if (
      typeof meta.i !== "string" ||
      typeof meta.ts !== "number" ||
      typeof meta.e !== "number"
    ) {
      return null;
    }

    return {
      id: meta.i,
      content: content.trim(),
      type: typeStr as MessageType,
      timestamp: meta.ts,
      expiry: meta.e,
      lat: meta.lat,
      lon: meta.lon,
      locationName: meta.loc,
    };
  } catch (e) {
    console.error("Failed to decode QR message", e);
    return null;
  }
}
