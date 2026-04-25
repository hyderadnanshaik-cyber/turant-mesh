import type { Message } from "./types";

export const NEARBY_OFFER_PREFIX = "TURANT_NR:offer:";
export const NEARBY_ANSWER_PREFIX = "TURANT_NR:answer:";

export interface NearbySession {
  pc: RTCPeerConnection;
  channel?: RTCDataChannel;
}

export function isWebRTCSupported(): boolean {
  return (
    typeof RTCPeerConnection !== "undefined" &&
    typeof RTCPeerConnection.prototype.createOffer === "function"
  );
}

export function isNearbyOffer(s: string): boolean {
  return s.startsWith(NEARBY_OFFER_PREFIX);
}

export function isNearbyAnswer(s: string): boolean {
  return s.startsWith(NEARBY_ANSWER_PREFIX);
}

export function isNearbyPayload(s: string): boolean {
  return isNearbyOffer(s) || isNearbyAnswer(s);
}

/** Waits for ICE gathering to complete with a 6s timeout fallback */
function waitForICEGathering(pc: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === "complete") {
      resolve();
      return;
    }
    const onStateChange = () => {
      if (pc.iceGatheringState === "complete") {
        pc.removeEventListener("icegatheringstatechange", onStateChange);
        resolve();
      }
    };
    pc.addEventListener("icegatheringstatechange", onStateChange);
    // Fallback: resolve after 6s even if gathering is incomplete
    setTimeout(resolve, 6000);
  });
}

/**
 * SENDER: Creates a WebRTC offer, waits for ICE gathering, encodes as QR payload.
 */
export async function createOfferSession(
  onReceiveMessage: (msg: Message) => void
): Promise<{ session: NearbySession; offerPayload: string }> {
  const pc = new RTCPeerConnection({ iceServers: [] });
  const channel = pc.createDataChannel("turant-mesh", { ordered: true });

  const session: NearbySession = { pc, channel };

  channel.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data as string) as Partial<Message>;
      if (data.id && data.content && data.type && data.timestamp && data.expiry) {
        onReceiveMessage(data as Message);
      }
    } catch {
      console.error("NearbyShare: failed to parse received message");
    }
  };

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitForICEGathering(pc);

  const sdp = pc.localDescription!.sdp;
  const offerPayload = NEARBY_OFFER_PREFIX + btoa(sdp);
  return { session, offerPayload };
}

/**
 * RECEIVER: Creates a WebRTC answer from an offer payload.
 */
export async function createAnswerSession(
  offerPayload: string,
  onReceiveMessage: (msg: Message) => void,
  onChannelOpen: () => void
): Promise<{ session: NearbySession; answerPayload: string }> {
  if (!isNearbyOffer(offerPayload)) throw new Error("Invalid offer payload");

  const sdp = atob(offerPayload.slice(NEARBY_OFFER_PREFIX.length));
  const pc = new RTCPeerConnection({ iceServers: [] });
  const session: NearbySession = { pc };

  pc.ondatachannel = (event) => {
    session.channel = event.channel;
    event.channel.onopen = onChannelOpen;
    event.channel.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data as string) as Partial<Message>;
        if (data.id && data.content && data.type && data.timestamp && data.expiry) {
          onReceiveMessage(data as Message);
        }
      } catch {
        console.error("NearbyShare: failed to parse received message");
      }
    };
  };

  await pc.setRemoteDescription({ type: "offer", sdp });
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await waitForICEGathering(pc);

  const answerSdp = pc.localDescription!.sdp;
  const answerPayload = NEARBY_ANSWER_PREFIX + btoa(answerSdp);
  return { session, answerPayload };
}

/**
 * SENDER: Completes the handshake by consuming the receiver's answer.
 */
export async function completeOfferWithAnswer(
  session: NearbySession,
  answerPayload: string
): Promise<void> {
  if (!isNearbyAnswer(answerPayload)) throw new Error("Invalid answer payload");
  const sdp = atob(answerPayload.slice(NEARBY_ANSWER_PREFIX.length));
  await session.pc.setRemoteDescription({ type: "answer", sdp });
}

/**
 * Waits for data channel to open with a timeout.
 */
export function waitForChannelOpen(
  channel: RTCDataChannel,
  timeoutMs = 10_000
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (channel.readyState === "open") {
      resolve();
      return;
    }
    const timeout = setTimeout(() => {
      reject(new Error("Data channel did not open in time"));
    }, timeoutMs);

    channel.onopen = () => {
      clearTimeout(timeout);
      resolve();
    };
    channel.onerror = () => {
      clearTimeout(timeout);
      reject(new Error("Data channel error"));
    };
  });
}

/**
 * Sends a message through an open data channel.
 */
export function sendMessageViaSession(
  session: NearbySession,
  msg: Message
): boolean {
  if (!session.channel || session.channel.readyState !== "open") return false;
  try {
    const payload = JSON.stringify({
      id: msg.id,
      content: msg.content.trim(),
      type: msg.type,
      timestamp: msg.timestamp,
      expiry: msg.expiry,
      lat: msg.lat,
      lon: msg.lon,
      locationName: msg.locationName,
    });
    session.channel.send(payload);
    return true;
  } catch {
    return false;
  }
}
